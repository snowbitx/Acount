import Foundation

struct EnvironmentDraft: Identifiable, Codable, Equatable {
    var id: String
    var label: String
    var username: String
    var password: String
    var website: String

    init(id: String = UUID().uuidString, label: String = "", username: String = "", password: String = "", website: String = "") {
        self.id = id
        self.label = label == "默认环境" ? "" : label
        self.username = username
        self.password = password
        self.website = website
    }

    var isOnlyPassword: Bool {
        label.isEmpty && username.isEmpty && website.isEmpty
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id).isEmpty ? UUID().uuidString : c.flexString(.id)
        self.label = c.flexString(.label) == "默认环境" ? "" : c.flexString(.label)
        self.username = c.flexString(.username)
        self.password = c.flexString(.password)
        self.website = c.flexString(.website)
    }
}

struct AccountModel: Identifiable, Codable, Equatable {
    var id: String
    var name: String
    var group: String
    var environments: [EnvironmentDraft]
    var notes: String
    var createdAt: String
    var updatedAt: String
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id)
        self.name = c.flexString(.name)
        self.group = c.flexString(.group)
        self.environments = (try? c.decodeIfPresent([EnvironmentDraft].self, forKey: .environments)) ?? []
        self.notes = c.flexString(.notes)
        self.createdAt = c.flexString(.createdAt)
        self.updatedAt = c.flexString(.updatedAt)
    }
}

struct WebsiteModel: Identifiable, Codable, Equatable {
    var id: String
    var title: String
    var url: String
    var purpose: String
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id)
        self.title = c.flexString(.title)
        self.url = c.flexString(.url)
        self.purpose = c.flexString(.purpose)
    }
}

struct TodoModel: Identifiable, Codable, Equatable {
    var id: String
    var title: String
    var notes: String
    var priority: String
    var dueDate: String
    var completed: Bool
    var completedAt: String

    var priorityLabel: String {
        switch priority {
        case "high": return "高优先级"
        case "low": return "低优先级"
        default: return "中优先级"
        }
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id)
        self.title = c.flexString(.title)
        self.notes = c.flexString(.notes)
        self.priority = c.flexString(.priority).isEmpty ? "medium" : c.flexString(.priority)
        self.dueDate = c.flexString(.dueDate)
        self.completed = c.flexBool(.completed)
        self.completedAt = c.flexString(.completedAt)
    }
}

struct MemoModel: Identifiable, Codable, Equatable {
    var id: String
    var title: String
    var content: String
    var pinned: Bool
    var updatedAt: String

    var displayTitle: String {
        let explicit = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !explicit.isEmpty { return explicit }
        let first = content.components(separatedBy: .newlines).first(where: { !$0.trimmingCharacters(in: .whitespaces).isEmpty }) ?? ""
        let trimmed = first.trimmingCharacters(in: .whitespaces)
        if trimmed.isEmpty { return "无标题备忘" }
        return String(trimmed.prefix(26))
    }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id)
        self.title = c.flexString(.title)
        self.content = c.flexString(.content)
        self.pinned = c.flexBool(.pinned)
        self.updatedAt = c.flexString(.updatedAt)
    }
}

struct ConfigModel: Identifiable, Codable, Equatable {
    var id: String
    var key: String
    var value: String
    var note: String
    var pinned: Bool
    var updatedAt: String
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.id = c.flexString(.id)
        self.key = c.flexString(.key)
        self.value = c.flexString(.value)
        self.note = c.flexString(.note)
        self.pinned = c.flexBool(.pinned)
        self.updatedAt = c.flexString(.updatedAt)
    }
}

struct GroupSummary: Identifiable, Codable {
    var name: String
    var count: Int
    var id: String { name.lowercased() }
    init(from decoder: Decoder) throws { let c = try decoder.container(keyedBy: CodingKeys.self); name = c.flexString(.name); count = (try? c.decodeIfPresent(Int.self, forKey: .count)) ?? 0 }
}

enum AppSection: String, CaseIterable, Identifiable {
    case accounts
    case websites
    case todos
    case memos
    case configs

    var id: String { rawValue }

    var title: String {
        switch self {
        case .accounts: return "全部账号"
        case .websites: return "网站列表"
        case .todos: return "待办事项"
        case .memos: return "备忘录"
        case .configs: return "配置项"
        }
    }

    var icon: String {
        switch self {
        case .accounts: return "shield.fill"
        case .websites: return "globe"
        case .todos: return "checkmark.square"
        case .memos: return "doc.text"
        case .configs: return "slider.horizontal.3"
        }
    }
}


private extension KeyedDecodingContainer {
    func flexString(_ key: K) -> String {
        if let s = try? decodeIfPresent(String.self, forKey: key) { return s }
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return String(i) }
        if let b = try? decodeIfPresent(Bool.self, forKey: key) { return b ? "true" : "false" }
        return ""
    }
    func flexBool(_ key: K) -> Bool {
        if let b = try? decodeIfPresent(Bool.self, forKey: key) { return b }
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return i != 0 }
        return false
    }
}

func formatShortDate(_ iso: String) -> String {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let date = f.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
    guard let date else { return "" }
    let out = DateFormatter()
    out.locale = Locale(identifier: "zh_CN")
    let calendar = Calendar.current
    if calendar.component(.year, from: date) == calendar.component(.year, from: Date()) {
        out.dateFormat = "M月d日"
    } else {
        out.dateFormat = "yyyy年M月d日"
    }
    return out.string(from: date)
}
