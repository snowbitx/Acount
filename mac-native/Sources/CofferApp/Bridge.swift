import Foundation

enum CoreError: LocalizedError {
    case message(String)
    var errorDescription: String? {
        switch self {
        case .message(let m): return m
        }
    }
}

enum Core {
    private struct Envelope<T: Decodable>: Decodable {
        let ok: Bool
        let data: T?
        let error: String?
    }

    private static func decode<T: Decodable>(_ buf: CofferBuffer, as type: T.Type) throws -> T {
        defer { coffer_free_buffer(buf) }
        guard let ptr = buf.ptr, buf.len > 0 else {
            throw CoreError.message("核心返回为空")
        }
        let data = Data(bytes: ptr, count: buf.len)
        let envelope = try JSONDecoder().decode(Envelope<T>.self, from: data)
        if envelope.ok {
            if let d = envelope.data {
                return d
            }
            throw CoreError.message("核心返回数据为空")
        }
        throw CoreError.message(envelope.error ?? "操作失败")
    }

    private static func decodeVoid(_ buf: CofferBuffer) throws {
        defer { coffer_free_buffer(buf) }
        guard let ptr = buf.ptr, buf.len > 0 else { throw CoreError.message("核心返回为空") }
        let data = Data(bytes: ptr, count: buf.len)
        struct SimpleResp: Decodable { let ok: Bool; let error: String? }
        let res = try JSONDecoder().decode(SimpleResp.self, from: data)
        if !res.ok {
            throw CoreError.message(res.error ?? "操作失败")
        }
    }

    private static func jsonString(_ value: [String: Any]) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: value)) ?? Data()
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    static func status() -> (exists: Bool, unlocked: Bool) {
        struct S: Decodable { let exists: Bool; let unlocked: Bool }
        let s = (try? decode(coffer_status(), as: S.self)) ?? S(exists: false, unlocked: false)
        return (s.exists, s.unlocked)
    }

    static func create(password: String) throws {
        try decodeVoid(password.withCString { coffer_create($0) })
    }

    static func unlock(password: String) throws {
        try decodeVoid(password.withCString { coffer_unlock($0) })
    }

    static func lock() {
        coffer_free_buffer(coffer_lock())
    }

    static func sessionKey() throws -> String {
        try decode(coffer_session_key(), as: String.self)
    }

    static func unlockWithKey(_ key: String) throws {
        try decodeVoid(key.withCString { coffer_unlock_with_key($0) })
    }

    static func listAccounts(query: String = "") throws -> [AccountModel] {
        try decode(query.withCString { coffer_list_accounts($0) }, as: [AccountModel].self)
    }

    static func createAccount(_ payload: [String: Any]) throws -> [AccountModel] {
        let json = String(data: try JSONSerialization.data(withJSONObject: payload), encoding: .utf8) ?? "{}"
        return try decode(json.withCString { coffer_create_account($0) }, as: [AccountModel].self)
    }

    static func updateAccount(id: String, payload: [String: Any]) throws -> [AccountModel] {
        let json = String(data: try JSONSerialization.data(withJSONObject: payload), encoding: .utf8) ?? "{}"
        return try decode(id.withCString { cid in json.withCString { cjson in coffer_update_account(cid, cjson) } }, as: [AccountModel].self)
    }

    static func deleteAccount(id: String) throws -> [AccountModel] {
        try decode(id.withCString { coffer_delete_account($0) }, as: [AccountModel].self)
    }

    static func listGroups() throws -> [GroupSummary] {
        try decode(coffer_list_groups(), as: [GroupSummary].self)
    }

    static func createGroup(name: String) throws -> [GroupSummary] {
        try decode(name.withCString { coffer_create_group($0) }, as: [GroupSummary].self)
    }

    static func renameGroup(name: String, next: String) throws -> [GroupSummary] {
        try decode(name.withCString { a in next.withCString { b in coffer_rename_group(a, b) } }, as: [GroupSummary].self)
    }

    static func deleteGroup(name: String) throws -> [GroupSummary] {
        try decode(name.withCString { coffer_delete_group($0) }, as: [GroupSummary].self)
    }

    static func listWebsites() throws -> [WebsiteModel] {
        try decode(coffer_list_websites(), as: [WebsiteModel].self)
    }

    static func createWebsite(title: String, url: String, purpose: String) throws -> [WebsiteModel] {
        let json = jsonString(["title": title, "url": url, "purpose": purpose])
        return try decode(json.withCString { coffer_create_website($0) }, as: [WebsiteModel].self)
    }

    static func updateWebsite(id: String, title: String, url: String, purpose: String) throws -> [WebsiteModel] {
        let json = jsonString(["title": title, "url": url, "purpose": purpose])
        return try decode(id.withCString { cid in json.withCString { cjson in coffer_update_website(cid, cjson) } }, as: [WebsiteModel].self)
    }

    static func deleteWebsite(id: String) throws -> [WebsiteModel] {
        try decode(id.withCString { coffer_delete_website($0) }, as: [WebsiteModel].self)
    }

    static func listTodos() throws -> [TodoModel] {
        try decode(coffer_list_todos(), as: [TodoModel].self)
    }

    static func createTodo(title: String, priority: String, dueDate: String, notes: String) throws -> [TodoModel] {
        let json = jsonString(["title": title, "priority": priority, "dueDate": dueDate, "notes": notes])
        return try decode(json.withCString { coffer_create_todo($0) }, as: [TodoModel].self)
    }

    static func updateTodo(id: String, title: String, priority: String, dueDate: String, notes: String) throws -> [TodoModel] {
        let json = jsonString(["title": title, "priority": priority, "dueDate": dueDate, "notes": notes])
        return try decode(id.withCString { cid in json.withCString { cjson in coffer_update_todo(cid, cjson) } }, as: [TodoModel].self)
    }

    static func toggleTodo(id: String) throws -> [TodoModel] {
        try decode(id.withCString { coffer_toggle_todo($0) }, as: [TodoModel].self)
    }

    static func deleteTodo(id: String) throws -> [TodoModel] {
        try decode(id.withCString { coffer_delete_todo($0) }, as: [TodoModel].self)
    }

    static func clearCompletedTodos() throws -> [TodoModel] {
        try decode(coffer_clear_completed_todos(), as: [TodoModel].self)
    }

    static func listMemos(query: String = "") throws -> [MemoModel] {
        try decode(query.withCString { coffer_list_memos($0) }, as: [MemoModel].self)
    }

    static func createMemo(title: String, content: String, pinned: Bool) throws -> [MemoModel] {
        let json = jsonString(["title": title, "content": content, "pinned": pinned] as [String: Any])
        return try decode(json.withCString { coffer_create_memo($0) }, as: [MemoModel].self)
    }

    static func updateMemo(id: String, title: String, content: String, pinned: Bool) throws -> [MemoModel] {
        let json = jsonString(["title": title, "content": content, "pinned": pinned] as [String: Any])
        return try decode(id.withCString { cid in json.withCString { cjson in coffer_update_memo(cid, cjson) } }, as: [MemoModel].self)
    }

    static func deleteMemo(id: String) throws -> [MemoModel] {
        try decode(id.withCString { coffer_delete_memo($0) }, as: [MemoModel].self)
    }

    static func listConfigs(query: String = "") throws -> [ConfigModel] {
        try decode(query.withCString { coffer_list_configs($0) }, as: [ConfigModel].self)
    }

    static func createConfig(key: String, value: String, note: String, pinned: Bool) throws -> [ConfigModel] {
        let json = jsonString(["key": key, "value": value, "note": note, "pinned": pinned] as [String: Any])
        return try decode(json.withCString { coffer_create_config($0) }, as: [ConfigModel].self)
    }

    static func updateConfig(id: String, key: String, value: String, note: String, pinned: Bool) throws -> [ConfigModel] {
        let json = jsonString(["key": key, "value": value, "note": note, "pinned": pinned] as [String: Any])
        return try decode(id.withCString { cid in json.withCString { cjson in coffer_update_config(cid, cjson) } }, as: [ConfigModel].self)
    }

    static func deleteConfig(id: String) throws -> [ConfigModel] {
        try decode(id.withCString { coffer_delete_config($0) }, as: [ConfigModel].self)
    }

    static func changePassword(current: String, next: String) throws {
        try decodeVoid(current.withCString { a in next.withCString { b in coffer_change_password(a, b) } })
    }

    static func exportBackup(to path: String) throws {
        try decodeVoid(path.withCString { coffer_export_backup($0) })
    }

    static func importBackup(from path: String, password: String) throws {
        try decodeVoid(path.withCString { p in password.withCString { pw in coffer_import_backup(p, pw) } })
    }

    static func today() -> String {
        (try? decode(coffer_today_local(), as: String.self)) ?? ""
    }
}
