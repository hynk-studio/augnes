// Run only as a child of the trusted, loopback-only project broker.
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

func profile(_ path: String, create: Bool) throws -> SigningKey {
    let dir = open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
    guard dir >= 0 else { throw Refusal.unavailable }
    defer { close(dir) }
    var info = stat()
    guard fstat(dir, &info) == 0, info.st_uid == getuid(), info.st_mode & 0o777 == 0o700 else {
        throw Refusal.unavailable
    }
    let flags = create ? O_WRONLY | O_CREAT | O_EXCL : O_RDONLY | O_NONBLOCK
    let fd = openat(dir, "signing.handle", flags | O_NOFOLLOW, 0o600)
    guard fd >= 0 else { throw Refusal.unavailable }
    let file = FileHandle(fileDescriptor: fd, closeOnDealloc: false)
    defer { close(fd) }
    guard fstat(fd, &info) == 0, info.st_uid == getuid(), info.st_nlink == 1,
          info.st_mode & S_IFMT == S_IFREG, info.st_mode & 0o777 == 0o600, info.st_size <= 8192 else {
        throw Refusal.unavailable
    }
    if create {
        guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
                                                           .privateKeyUsage, nil) else { throw Refusal.unavailable }
        let key = try SigningKey(compactRepresentable: false, accessControl: access)
        let handle = key.dataRepresentation
        guard (try? P256.Signing.PrivateKey(rawRepresentation: handle)) == nil else { throw Refusal.unavailable }
        try file.write(contentsOf: handle)
        try file.synchronize()
        return key
    }
    guard let handle = try file.read(upToCount: 8192) else { throw Refusal.unavailable }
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
          ["create", "public", "assert"].contains(CommandLine.arguments[1]) else { throw Refusal.unavailable }
    let action = CommandLine.arguments[1]
    let key = try profile(CommandLine.arguments[2], create: action == "create")
    let point = key.publicKey.rawRepresentation
    let jwk = ["kty": "EC", "crv": "P-256", "x": base64url(point.prefix(32)), "y": base64url(point.suffix(32))]
    let kid = base64url(Data(SHA256.hash(data: try encode(jwk))))
    if action != "assert" { return try encode(jwk.merging(["kid": kid]) { _, value in value }) }

    // This helper is not an arbitrary signing interface. The client ID
    // comes from the public key and only the local token endpoint is valid.
    guard let audience = readLine(), let url = URL(string: audience), let port = url.port,
          (1...65535).contains(port), audience == "https://127.0.0.1:\(port)/oauth/agent-keys" else {
        throw Refusal.unavailable
    }
    let now = Int(Date().timeIntervalSince1970)
    let header = try encode(["alg": "ES256", "kid": kid])
    let claims = try encode(["iss": kid, "sub": kid, "aud": audience, "jti": UUID().uuidString.lowercased(),
                             "iat": now, "nbf": now, "exp": now + 60])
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
