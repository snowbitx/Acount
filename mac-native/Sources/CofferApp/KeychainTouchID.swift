import Foundation
import LocalAuthentication
import Security

enum TouchIDKeychain {
    private static let service = "com.snowbitx.coffer"
    private static let account = "session-key"

    static func isAvailable() -> Bool {
        let ctx = LAContext()
        var err: NSError?
        return ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
    }

    /// Prompt system Touch ID once to confirm user intent, then store session key in Keychain.
    static func save(sessionKeyBase64: String, reason: String) async throws {
        try await authenticateBiometrics(reason: reason)
        guard let data = sessionKeyBase64.data(using: .utf8) else {
            throw CoreError.message("会话密钥格式无效")
        }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let baseQuery: [String: Any] = [
                    kSecClass as String: kSecClassGenericPassword,
                    kSecAttrService as String: service,
                    kSecAttrAccount as String: account,
                ]
                SecItemDelete(baseQuery as CFDictionary)
                var attributes = baseQuery
                attributes[kSecValueData as String] = data
                attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
                let status = SecItemAdd(attributes as CFDictionary, nil)
                if status == errSecSuccess {
                    continuation.resume()
                } else {
                    continuation.resume(throwing: CoreError.message("保存指纹凭据到钥匙串失败 (\(status))"))
                }
            }
        }
    }

    static func load(reason: String) async throws -> String {
        // Show system Touch ID prompt; once passed, read key from Keychain.
        try await authenticateBiometrics(reason: reason)
        return try await withCheckedThrowingContinuation { continuation in
            DispatchQueue.global(qos: .userInitiated).async {
                let query: [String: Any] = [
                    kSecClass as String: kSecClassGenericPassword,
                    kSecAttrService as String: service,
                    kSecAttrAccount as String: account,
                    kSecReturnData as String: true,
                ]
                var item: CFTypeRef?
                let status = SecItemCopyMatching(query as CFDictionary, &item)
                guard status == errSecSuccess, let data = item as? Data, let str = String(data: data, encoding: .utf8) else {
                    continuation.resume(throwing: CoreError.message("钥匙串中没有找到指纹解锁凭据 (\(status))"))
                    return
                }
                continuation.resume(returning: str)
            }
        }
    }

    static func authenticateBiometrics(reason: String) async throws {
        let context = LAContext()
        context.localizedFallbackTitle = "使用主密码"
        var evalError: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &evalError) else {
            throw CoreError.message("当前设备无法使用 Touch ID（\(evalError?.localizedDescription ?? "不可用")）")
        }
        try await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason)
    }

    static func hasStoredCredential() -> Bool {
        // Check presence without prompting Touch ID dialog: use LAContext so SecItemCopyMatching doesn't trigger ACL UI
        let context = LAContext()
        context.interactionNotAllowed = true
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: false,
            kSecUseAuthenticationContext as String: context,
        ]
        let status = SecItemCopyMatching(query as CFDictionary, nil)
        return status == errSecSuccess
    }

    static func clear() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
