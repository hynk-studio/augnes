// Run only as a child of the trusted project broker.
// The directory is an operator-created, private, disposable profile.
// CryptoKit returns an opaque device-bound representation. Never import
// an operator's existing key or fall back to a software signing key.
import CryptoKit
import Darwin
import Foundation
import Security

enum Refusal: Error { case unavailable }
typealias SigningKey = SecureEnclave.P256.Signing.PrivateKey

func base64url(_ data: Data) -> String {
    data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
}

func encode(_ fields: [String: Any]) throws -> Data {
    try JSONSerialization.data(withJSONObject: fields, options: [.sortedKeys, .withoutEscapingSlashes])
}

func protectedFile(_ dir: Int32, _ name: String, create: Bool = false) throws -> FileHandle {
    let flags = create ? O_WRONLY | O_CREAT | O_EXCL : O_RDONLY | O_NONBLOCK
    let fd = openat(dir, name, flags | O_NOFOLLOW, 0o600)
    guard fd >= 0 else { throw Refusal.unavailable }
    var info = stat()
    guard fstat(fd, &info) == 0, info.st_uid == getuid(), info.st_nlink == 1,
          info.st_mode & S_IFMT == S_IFREG, info.st_mode & 0o777 == 0o600, info.st_size <= 8192 else {
        close(fd)
        throw Refusal.unavailable
    }
    return FileHandle(fileDescriptor: fd, closeOnDealloc: true)
}

// Only the protected file can designate a trial. Bind it at creation so
// replacing the file cannot repoint a previously enrolled key.
struct Trial {
    let origin: String
    let certificate: String
    let fingerprint: String
    let binding: Data

    init(_ dir: Int32) throws {
        let file = try protectedFile(dir, "trial.json")
        guard let data = try file.read(upToCount: 8193), data.count <= 8192,
              let fields = try JSONSerialization.jsonObject(with: data) as? [String: String],
              fields.count == 2, try encode(fields) == data,
              let encoded = fields["certificate"], let der = Data(base64Encoded: encoded),
              der.base64EncodedString() == encoded,
              let leaf = SecCertificateCreateWithData(nil, der as CFData), SecCertificateCopyData(leaf) as Data == der,
              let value = fields["origin"], let url = URL(string: value), let host = url.host,
              host.utf8.count <= 253,
              host.range(of: #"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$"#,
                         options: .regularExpression) != nil,
              value == "https://" + host + (url.port.map { ":\($0)" } ?? ""),
              url.port != 443, (1...65535).contains(url.port ?? 443) else { throw Refusal.unavailable }
        origin = value
        certificate = encoded
        fingerprint = "sha256:" + SHA256.hash(data: der).map { String(format: "%02x", $0) }.joined()
        binding = Data("augnes-trial-v1\n".utf8) + data
    }
}

struct TrialHandle: Codable {
    let handle: Data
    let signature: Data
}

func profile(_ dir: Int32, create: Bool, trial: Trial?) throws -> SigningKey {
    let file = try protectedFile(dir, "signing.handle", create: create)
    if create {
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
                                                           .privateKeyUsage, nil) else { throw Refusal.unavailable }
        let key = try SigningKey(compactRepresentable: false, accessControl: access)
        let handle = key.dataRepresentation
        guard (try? P256.Signing.PrivateKey(rawRepresentation: handle)) == nil else { throw Refusal.unavailable }
        if let trial {
            let signature = try key.signature(for: trial.binding).rawRepresentation
            try file.write(contentsOf: JSONEncoder().encode(TrialHandle(handle: handle, signature: signature)))
        } else {
            try file.write(contentsOf: handle)
        }
        try file.synchronize()
        return key
    }
    guard let handle = try file.read(upToCount: 8192) else { throw Refusal.unavailable }
    if let trial {
        let stored = try JSONDecoder().decode(TrialHandle.self, from: handle)
        let key = try SigningKey(dataRepresentation: stored.handle)
        let signature = try P256.Signing.ECDSASignature(rawRepresentation: stored.signature)
        guard key.publicKey.isValidSignature(signature, for: trial.binding) else { throw Refusal.unavailable }
        return key
    }
    return try SigningKey(dataRepresentation: handle)
}

func privateStream(_ fd: Int32) -> Bool {
    var info = stat()
    guard fstat(fd, &info) == 0 else { return false }
    let kind = info.st_mode & S_IFMT
    return kind == S_IFIFO || kind == S_IFSOCK
}

func run() throws -> Data {
    guard SecureEnclave.isAvailable, CommandLine.arguments.count == 3,
          privateStream(STDIN_FILENO), privateStream(STDOUT_FILENO),
          ["create", "public", "assert", "create-trial", "public-trial", "assert-trial"]
              .contains(CommandLine.arguments[1]) else { throw Refusal.unavailable }
    let action = CommandLine.arguments[1]
    let dir = open(CommandLine.arguments[2], O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
    guard dir >= 0 else { throw Refusal.unavailable }
    defer { close(dir) }
    var info = stat()
    guard fstat(dir, &info) == 0, info.st_uid == getuid(), info.st_mode & 0o777 == 0o700 else {
        throw Refusal.unavailable
    }
    let trial = action.hasSuffix("-trial") ? try Trial(dir) : nil
    let key = try profile(dir, create: action.hasPrefix("create"), trial: trial)
    let point = key.publicKey.rawRepresentation
    let jwk = ["kty": "EC", "crv": "P-256", "x": base64url(point.prefix(32)), "y": base64url(point.suffix(32))]
    let kid = base64url(Data(SHA256.hash(data: try encode(jwk))))
    if !action.hasPrefix("assert") {
        let publicKey = jwk.merging(["kid": kid]) { _, value in value }
        if let trial {
            return try encode(["jwk": publicKey, "origin": trial.origin, "certificate": trial.certificate])
        }
        return try encode(publicKey)
    }

    guard let audience = readLine() else { throw Refusal.unavailable }
    if let trial {
        guard audience == trial.origin + "/oauth/agent-keys" else { throw Refusal.unavailable }
    } else {
        guard let url = URL(string: audience), let port = url.port,
              (1...65535).contains(port), audience == "https://127.0.0.1:\(port)/oauth/agent-keys" else {
            throw Refusal.unavailable
        }
    }
    let now = Int(Date().timeIntervalSince1970)
    let header = try encode(["alg": "ES256", "kid": kid])
    var payload: [String: Any] = ["iss": kid, "sub": kid, "aud": audience, "jti": UUID().uuidString.lowercased(),
                                  "iat": now, "nbf": now, "exp": now + 60]
    if let trial { payload["augnes_service_cert"] = trial.fingerprint }
    let claims = try encode(payload)
    let input = base64url(header) + "." + base64url(claims)
    let signature = try key.signature(for: Data(input.utf8))
    return Data((input + "." + base64url(signature.rawRepresentation)).utf8)
}

do {
    FileHandle.standardOutput.write(try run())
} catch {
    FileHandle.standardError.write(Data("Secure Enclave signing profile unavailable.\n".utf8))
    exit(1)
}
