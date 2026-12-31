use coffer_core::{AccountInput, ConfigInput, Environment, MemoInput, TodoInput, VaultSession, WebsiteInput};
use std::path::PathBuf;

fn main() {
    let dir = PathBuf::from(std::env::args().nth(1).expect("dir"));
    let mode = std::env::args().nth(2).unwrap_or_else(|| "read".to_string());
    let mut session = VaultSession::new(&dir);
    if mode == "create" {
        session.create("cross-password-123").unwrap();
        session
            .create_account(AccountInput {
                name: "GitHub".into(),
                group: "工作".into(),
                notes: "跨语言测试备注".into(),
                environments: vec![Environment {
                    id: "".into(),
                    label: "生产环境".into(),
                    username: "octo@example.com".into(),
                    password: "pw-中文-秘密".into(),
                    website: "https://github.com".into(),
                }],
            })
            .unwrap();
        session.create_todo(TodoInput { title: "写测试".into(), notes: "交叉验证".into(), priority: "high".into(), due_date: "2026-12-25".into() }).unwrap();
        session.create_memo(MemoInput { title: "备忘".into(), content: "第一行\n第二行".into(), pinned: true }).unwrap();
        session.create_config(ConfigInput { key: "前端源".into(), value: "https://registry.npmmirror.com".into(), note: "镜像".into(), pinned: false }).unwrap();
        session.create_website(WebsiteInput { title: "公司门户".into(), url: "portal.example.com".into(), purpose: "内部入口".into() }).unwrap();
        session.lock();
        session.unlock("cross-password-123").unwrap();
        println!("rust_created_and_unlocked");
    } else {
        session.unlock("cross-password-123").unwrap();
        let accounts = session.list_accounts(None).unwrap();
        assert_eq!(accounts.len(), 2, "expected 2 accounts");
        println!("rust_read_accounts_count={}", accounts.len());
        session.create_memo(MemoInput { title: "Rust添加的备忘".into(), content: "node should read this".into(), pinned: false }).unwrap();
        session.lock();
    }
}
