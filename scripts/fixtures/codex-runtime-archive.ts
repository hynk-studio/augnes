import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_V01, type CodexQualifiedRuntimeArtifactV01 } from "../../lib/vnext/native-host/codex-qualified-runtime-registry";

// Synthetic archive bytes only. No native executable or provider is used.
export interface FixtureArtifact {
  artifact: CodexQualifiedRuntimeArtifactV01;
  archive: Buffer;
  native: Buffer;
}

export function fixtureArtifact(version: string, index: number, payloadBytes = 0): FixtureArtifact {
  const native = Buffer.concat([Buffer.from(`fixture-native:${version}:${index}\n`), Buffer.alloc(payloadBytes, index)]);
  const archive = archiveFrom([tarMember("codex-aarch64-apple-darwin", native)]);
  const artifact = structuredClone(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts[0]!) as CodexQualifiedRuntimeArtifactV01;
  artifact.entry_id = `codex-rust-v${version}-darwin-arm64-${index}`;
  artifact.version = version;
  artifact.release_tag = `rust-v${version}`;
  artifact.tagged_source_commit = index.toString(16).padStart(40, "0").slice(-40);
  artifact.official_release = { repository: "openai/codex", release_id: 400_000_000 + index, url: `https://github.com/openai/codex/releases/tag/rust-v${version}` };
  artifact.qualified_provenance_asset = {
    ...artifact.qualified_provenance_asset,
    asset_id: 600_000_000 + index,
    size_bytes: archive.length,
    digest: sha256(archive),
  };
  artifact.native_executable_sha256 = sha256(native);
  (artifact.lanes.ordinary_chatgpt_auth as any).qualified_at =
    "2026-09-03T01:17:35.000Z";
  return { artifact, archive, native };
}

export function tarMember(
  name: string,
  bytes: Buffer,
  mode = 0o755,
  type = "0",
  declaredSize = bytes.length,
): { name: string; bytes: Buffer; mode: number; type: string; declaredSize: number } {
  return { name, bytes, mode, type, declaredSize };
}

export function archiveFrom(entries: ReturnType<typeof tarMember>[]): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    const header = Buffer.alloc(512);
    writeTarString(header, 0, 100, entry.name);
    writeTarOctal(header, 100, 8, entry.mode);
    writeTarOctal(header, 108, 8, 0);
    writeTarOctal(header, 116, 8, 0);
    writeTarOctal(header, 124, 12, entry.declaredSize);
    writeTarOctal(header, 136, 12, 0);
    header.fill(0x20, 148, 156);
    header.write(entry.type, 156, 1, "ascii");
    header.write("ustar\0", 257, 6, "ascii");
    header.write("00", 263, 2, "ascii");
    const checksum = [...header].reduce((sum, byte) => sum + byte, 0);
    const checksumText = checksum.toString(8).padStart(6, "0");
    header.write(checksumText, 148, 6, "ascii");
    header[154] = 0;
    header[155] = 0x20;
    blocks.push(header, entry.bytes, Buffer.alloc((512 - (entry.bytes.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks), { level: 6 });
}

function writeTarString(target: Buffer, offset: number, length: number, value: string): void {
  target.write(value, offset, Math.min(length, Buffer.byteLength(value)), "ascii");
}

function writeTarOctal(target: Buffer, offset: number, length: number, value: number): void {
  target.write(`${value.toString(8).padStart(length - 1, "0")}\0`, offset, length, "ascii");
}

export function sha256(value: Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}
