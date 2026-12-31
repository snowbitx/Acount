use aes_gcm::{
    aead::{Aead, KeyInit, Payload},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono_lite::{now_iso, today_local_string};
use rand::RngCore;
use scrypt::{scrypt, Params};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use thiserror::Error;
use unicode_normalization::UnicodeNormalization;
use uuid::Uuid;

mod chrono_lite {
    pub fn now_iso() -> String {
        // UTC ISO-8601 in milliseconds, matching JS new Date().toISOString()
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default();
        let secs = now.as_secs() as i64;
        let millis = now.subsec_millis();
        let days = secs.div_euclid(86400);
        let rem = secs.rem_euclid(86400);
        let (y, m, d) = civil_from_days(days);
        format!(
            "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.{:03}Z",
            y,
            m,
            d,
            rem / 3600,
            (rem % 3600) / 60,
            rem % 60,
            millis
        )
    }

    pub fn today_local_string() -> String {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64;
        let offset = local_utc_offset_seconds(now);
        let days = (now + offset).div_euclid(86400);
        let (y, m, d) = civil_from_days(days);
        format!("{:04}-{:02}-{:02}", y, m, d)
    }

    fn local_utc_offset_seconds(ts: i64) -> i64 {
        extern "C" {
            fn localtime_r(timep: *const i64, result: *mut Tm) -> *mut Tm;
        }
        #[repr(C)]
        struct Tm {
            tm_sec: i32,
            tm_min: i32,
            tm_hour: i32,
            tm_mday: i32,
            tm_mon: i32,
            tm_year: i32,
            tm_wday: i32,
            tm_yday: i32,
            tm_isdst: i32,
            tm_gmtoff: i64,
            tm_zone: *const std::os::raw::c_char,
        }
        unsafe {
            let mut tm = std::mem::zeroed::<Tm>();
            if localtime_r(&ts, &mut tm).is_null() {
                0
            } else {
                tm.tm_gmtoff
            }
        }
    }

    fn civil_from_days(z: i64) -> (i64, i64, i64) {
        let z = z + 719468;
        let era = if z >= 0 { z } else { z - 146096 } / 146097;
        let doe = (z - era * 146097) as u64;
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        let y = (yoe as i64) + era * 400;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let d = doy - (153 * mp + 2) / 5 + 1;
        let m = if mp < 10 { mp + 3 } else { mp - 9 };
        let y = if m <= 2 { y + 1 } else { y };
        (y, m as i64, d as i64)
    }
}

pub use chrono_lite::{now_iso as format_now_iso, today_local_string as format_today_local};

pub const FORMAT_VERSION: u32 = 1;
pub const KDF_N: u32 = 32768;
pub const KDF_R: u32 = 8;
pub const KDF_P: u32 = 1;
const KEY_BYTES: usize = 32;
const SALT_BYTES: usize = 16;
const IV_BYTES: usize = 12;
const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;
const MAX_ACCOUNTS: usize = 10000;
const MAX_ENVIRONMENTS: usize = 20;
const MAX_WEBSITES: usize = 500;
const MAX_GROUPS: usize = 200;
const MAX_TODOS: usize = 5000;
const MAX_MEMOS: usize = 2000;
const MAX_CONFIGS: usize = 2000;
const MAX_MEMO_CONTENT: usize = 20000;
const MAX_CONFIG_VALUE: usize = 10000;
const AAD: &[u8] = b"acount:vault-format:v1";

#[derive(Debug, Error)]
pub enum VaultError {
    #[error("{0}")]
    Message(String),
}

pub type VaultResult<T> = Result<T, VaultError>;

fn invalid(msg: impl Into<String>) -> VaultError {
    VaultError::Message(msg.into())
}

fn val_str<'de, D>(de: D, trim: bool) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(de)?;
    Ok(match v {
        Some(serde_json::Value::String(s)) => {
            if trim { s.trim().to_string() } else { s }
        }
        Some(serde_json::Value::Number(n)) => n.to_string(),
        Some(serde_json::Value::Bool(b)) => b.to_string(),
        _ => String::new(),
    })
}

fn val_bool<'de, D>(de: D) -> Result<bool, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(de)?;
    Ok(match v {
        Some(serde_json::Value::Bool(b)) => b,
        Some(serde_json::Value::String(s)) => s == "true" || s == "1",
        Some(serde_json::Value::Number(n)) => n.as_i64().unwrap_or(0) != 0,
        _ => false,
    })
}

fn val_envs<'de, D>(de: D) -> Result<Vec<Environment>, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let v = Option::<Vec<Environment>>::deserialize(de)?;
    Ok(v.unwrap_or_default())
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Environment {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub label: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub username: String,
    #[serde(deserialize_with = "val_str_raw")]
    pub password: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub website: String,
}

fn val_str_trim<'de, D: serde::Deserializer<'de>>(de: D) -> Result<String, D::Error> { val_str(de, true) }
fn val_str_raw<'de, D: serde::Deserializer<'de>>(de: D) -> Result<String, D::Error> { val_str(de, false) }

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Account {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub name: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub group: String,
    #[serde(deserialize_with = "val_envs")]
    pub environments: Vec<Environment>,
    #[serde(deserialize_with = "val_str_trim")]
    pub notes: String,
    #[serde(rename = "createdAt", deserialize_with = "val_str_trim")]
    pub created_at: String,
    #[serde(rename = "updatedAt", deserialize_with = "val_str_trim")]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Website {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub title: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub url: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub purpose: String,
    #[serde(rename = "createdAt", deserialize_with = "val_str_trim")]
    pub created_at: String,
    #[serde(rename = "updatedAt", deserialize_with = "val_str_trim")]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Todo {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub title: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub notes: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub priority: String,
    #[serde(rename = "dueDate", deserialize_with = "val_str_trim")]
    pub due_date: String,
    #[serde(deserialize_with = "val_bool")]
    pub completed: bool,
    #[serde(rename = "completedAt", deserialize_with = "val_str_trim")]
    pub completed_at: String,
    #[serde(rename = "createdAt", deserialize_with = "val_str_trim")]
    pub created_at: String,
    #[serde(rename = "updatedAt", deserialize_with = "val_str_trim")]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Memo {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub title: String,
    #[serde(deserialize_with = "val_str_raw")]
    pub content: String,
    #[serde(deserialize_with = "val_bool")]
    pub pinned: bool,
    #[serde(rename = "createdAt", deserialize_with = "val_str_trim")]
    pub created_at: String,
    #[serde(rename = "updatedAt", deserialize_with = "val_str_trim")]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct ConfigItem {
    #[serde(deserialize_with = "val_str_trim")]
    pub id: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub key: String,
    #[serde(deserialize_with = "val_str_raw")]
    pub value: String,
    #[serde(deserialize_with = "val_str_trim")]
    pub note: String,
    #[serde(deserialize_with = "val_bool")]
    pub pinned: bool,
    #[serde(rename = "createdAt", deserialize_with = "val_str_trim")]
    pub created_at: String,
    #[serde(rename = "updatedAt", deserialize_with = "val_str_trim")]
    pub updated_at: String,
}

fn null_vec<'de, D, T>(de: D) -> Result<Vec<T>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: serde::de::DeserializeOwned,
{
    let v = Option::<Vec<serde_json::Value>>::deserialize(de)?;
    Ok(match v {
        Some(items) => items
            .into_iter()
            .map(|item| serde_json::from_value(item).unwrap_or_else(|_| serde_json::from_value(serde_json::json!({})).unwrap()))
            .collect(),
        None => Vec::new(),
    })
}

#[derive(Deserialize)]
struct VaultRaw {
    #[serde(default, deserialize_with = "null_u32")]
    version: u32,
    #[serde(default, deserialize_with = "null_vec")]
    accounts: Vec<Account>,
    #[serde(rename = "accountOrder", default, deserialize_with = "null_vec")]
    account_order: Vec<String>,
    #[serde(default, deserialize_with = "null_vec")]
    websites: Vec<Website>,
    #[serde(default, deserialize_with = "null_vec")]
    groups: Vec<String>,
    #[serde(default, deserialize_with = "null_vec")]
    todos: Vec<Todo>,
    #[serde(default, deserialize_with = "null_vec")]
    memos: Vec<Memo>,
    #[serde(default, deserialize_with = "null_vec")]
    configs: Vec<ConfigItem>,
}

fn null_u32<'de, D: serde::Deserializer<'de>>(de: D) -> Result<u32, D::Error> {
    Ok(Option::<u32>::deserialize(de)?.unwrap_or(1))
}

#[derive(Serialize)]
pub struct Vault {
    pub version: u32,
    pub accounts: Vec<Account>,
    #[serde(rename = "accountOrder")]
    pub account_order: Vec<String>,
    pub websites: Vec<Website>,
    pub groups: Vec<String>,
    pub todos: Vec<Todo>,
    pub memos: Vec<Memo>,
    pub configs: Vec<ConfigItem>,
}

impl Default for Vault {
    fn default() -> Self {
        Self {
            version: FORMAT_VERSION,
            accounts: Vec::new(),
            account_order: Vec::new(),
            websites: Vec::new(),
            groups: Vec::new(),
            todos: Vec::new(),
            memos: Vec::new(),
            configs: Vec::new(),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(default)]
pub struct AccountInput {
    pub name: String,
    pub group: String,
    pub environments: Vec<Environment>,
    pub notes: String,
}

impl Default for AccountInput {
    fn default() -> Self {
        Self {
            name: String::new(),
            group: String::new(),
            environments: vec![Environment::default()],
            notes: String::new(),
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GroupSummary {
    pub name: String,
    pub count: usize,
}

#[derive(Deserialize)]
struct Envelope {
    version: u32,
    kdf: KdfInfo,
    cipher: CipherInfo,
}

#[derive(Deserialize)]
struct KdfInfo {
    name: String,
    #[serde(rename = "N")]
    n: u32,
    r: u32,
    p: u32,
    salt: String,
}

#[derive(Deserialize)]
struct CipherInfo {
    name: String,
    iv: String,
    tag: String,
    data: String,
}

#[derive(Serialize)]
struct EnvelopeOut<'a> {
    version: u32,
    kdf: KdfOut<'a>,
    cipher: CipherOut<'a>,
}

#[derive(Serialize)]
struct KdfOut<'a> {
    name: &'a str,
    #[serde(rename = "N")]
    n: u32,
    r: u32,
    p: u32,
    salt: &'a str,
}

#[derive(Serialize)]
struct CipherOut<'a> {
    name: &'a str,
    iv: &'a str,
    tag: &'a str,
    data: &'a str,
}

fn validate_text(value: &str, label: &str, max_chars: usize, required: bool, trim: bool) -> VaultResult<String> {
    let trimmed;
    let result = if trim {
        trimmed = value.trim();
        trimmed
    } else {
        value
    };
    if required && result.is_empty() {
        return Err(invalid(format!("请填写{}。", label)));
    }
    if result.chars().count() > max_chars {
        return Err(invalid(format!("{}不能超过 {} 个字符。", label, max_chars)));
    }
    Ok(result.to_string())
}

fn validate_password(password: &str) -> VaultResult<String> {
    let normalized: String = password.nfc().collect();
    let len = normalized.chars().count();
    if len < 8 {
        return Err(invalid("主密码至少需要 8 个字符。"));
    }
    if len > 1024 {
        return Err(invalid("主密码不能超过 1024 个字符。"));
    }
    Ok(normalized)
}

fn derive_key(password: &str, salt: &[u8]) -> VaultResult<Vec<u8>> {
    let params = Params::new(KDF_N.trailing_zeros() as u8, KDF_R, KDF_P, KEY_BYTES)
        .map_err(|_| invalid("密钥派生参数无效。"))?;
    let mut out = vec![0u8; KEY_BYTES];
    scrypt(password.as_bytes(), salt, &params, &mut out)
        .map_err(|_| invalid("密钥派生失败。"))?;
    Ok(out)
}

fn atomic_write(path: &Path, data: &[u8]) -> VaultResult<()> {
    let dir = path.parent().ok_or_else(|| invalid("保存路径无效。"))?;
    fs::create_dir_all(dir).map_err(|_| invalid("保存失败，请检查磁盘空间和文件权限。"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(dir, fs::Permissions::from_mode(0o700));
    }
    let tmp = dir.join(format!(
        ".{}.{}.tmp",
        path.file_name().and_then(|s| s.to_str()).unwrap_or("vault"),
        Uuid::new_v4().simple()
    ));
    {
        let mut opts = fs::OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        let mut file = opts.open(&tmp).map_err(|_| invalid("保存失败，请检查磁盘空间和文件权限。"))?;
        file.write_all(data).map_err(|_| invalid("写入文件失败。"))?;
        file.sync_all().map_err(|_| invalid("写入文件失败。"))?;
    }
    fs::rename(&tmp, path).map_err(|_| {
        let _ = fs::remove_file(&tmp);
        invalid("保存失败，请检查文件权限。")
    })
}

fn read_bounded(path: &Path) -> VaultResult<Vec<u8>> {
    let meta = fs::metadata(path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            invalid("没有找到本地保险库。")
        } else {
            invalid("读取保险库失败，请检查文件权限。")
        }
    })?;
    if !meta.is_file() || meta.len() > MAX_FILE_BYTES {
        return Err(invalid("保险库文件无效或过大。"));
    }
    fs::read(path).map_err(|_| invalid("读取保险库失败，请检查文件权限。"))
}

fn encrypt_vault(vault: &Vault, key: &[u8], salt: &[u8]) -> VaultResult<Vec<u8>> {
    let plaintext = serde_json::to_vec(vault).map_err(|_| invalid("数据序列化失败。"))?;
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| invalid("密钥无效。"))?;
    let mut iv = [0u8; IV_BYTES];
    rand::rngs::OsRng.fill_bytes(&mut iv);
    let ciphertext_with_tag = cipher
        .encrypt(Nonce::from_slice(&iv), Payload { msg: &plaintext, aad: AAD })
        .map_err(|_| invalid("加密失败。"))?;
    let (data, tag) = ciphertext_with_tag.split_at(ciphertext_with_tag.len() - 16);
    let out = EnvelopeOut {
        version: FORMAT_VERSION,
        kdf: KdfOut {
            name: "scrypt",
            n: KDF_N,
            r: KDF_R,
            p: KDF_P,
            salt: &B64.encode(salt),
        },
        cipher: CipherOut {
            name: "aes-256-gcm",
            iv: &B64.encode(iv),
            tag: &B64.encode(tag),
            data: &B64.encode(data),
        },
    };
    serde_json::to_vec_pretty(&out).map_err(|_| invalid("序列化保险库失败。"))
}

fn parse_envelope(raw: &[u8]) -> VaultResult<([u8; 12], Vec<u8>, Vec<u8>, Vec<u8>)> {
    let env: Envelope = serde_json::from_slice(raw).map_err(|_| invalid("保险库文件已损坏，无法读取。"))?;
    if env.version != FORMAT_VERSION
        || env.kdf.name != "scrypt"
        || env.kdf.n != KDF_N
        || env.kdf.r != KDF_R
        || env.kdf.p != KDF_P
        || env.cipher.name != "aes-256-gcm"
    {
        return Err(invalid("保险库格式不受支持。"));
    }
    let salt = B64.decode(&env.kdf.salt).map_err(|_| invalid("保险库文件已损坏。"))?;
    let iv = B64.decode(&env.cipher.iv).map_err(|_| invalid("保险库文件已损坏。"))?;
    let tag = B64.decode(&env.cipher.tag).map_err(|_| invalid("保险库文件已损坏。"))?;
    let data = B64.decode(&env.cipher.data).map_err(|_| invalid("保险库文件已损坏。"))?;
    if salt.len() != SALT_BYTES || iv.len() != IV_BYTES || tag.len() != 16 {
        return Err(invalid("保险库文件已损坏。"));
    }
    let mut iv_arr = [0u8; 12];
    iv_arr.copy_from_slice(&iv);
    Ok((iv_arr, salt, tag, data))
}

fn decrypt_with_key(raw: &[u8], key: &[u8]) -> VaultResult<Vault> {
    let (iv, _salt, tag, data) = parse_envelope(raw)?;
    let mut combined = data;
    combined.extend_from_slice(&tag);
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|_| invalid("密钥无效。"))?;
    let plaintext = cipher
        .decrypt(Nonce::from_slice(&iv), Payload { msg: &combined, aad: AAD })
        .map_err(|_| invalid("主密码错误，或保险库文件已损坏。"))?;
    let value: serde_json::Value = serde_json::from_slice(&plaintext).map_err(|_| invalid("保险库内容已损坏。"))?;
    validate_and_normalize_vault(value)
}

fn validate_and_normalize_vault(value: serde_json::Value) -> VaultResult<Vault> {
    let raw: VaultRaw = serde_json::from_value(value.clone()).map_err(|e| {
        eprintln!("vault raw parse error: {e}");
        invalid(format!("保险库内容已损坏（解析失败：{e}）。"))
    })?;
    let mut vault = Vault {
        version: raw.version,
        accounts: raw.accounts,
        account_order: raw.account_order,
        websites: raw.websites,
        groups: raw.groups,
        todos: raw.todos,
        memos: raw.memos,
        configs: raw.configs,
    };
    if vault.version != FORMAT_VERSION || vault.accounts.len() > MAX_ACCOUNTS {
        return Err(invalid("保险库内容已损坏。"));
    }
    let mut seen_ids = HashSet::new();
    let raw_accounts_arr = value.get("accounts").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    for (i, acc) in vault.accounts.iter_mut().enumerate() {
        if acc.id.len() < 8 || acc.id.len() > 80 || !seen_ids.insert(acc.id.clone()) {
            return Err(invalid("保险库中存在重复或无效的账号 ID。"));
        }
        // Legacy accounts without environments array: build from top-level fields like vault.js
        if acc.environments.is_empty() {
            let raw_acc = raw_accounts_arr.get(i).cloned().unwrap_or(serde_json::json!({}));
            acc.environments = vec![Environment {
                id: format!("{}:default", acc.id),
                label: raw_acc.get("label").and_then(|v| v.as_str()).unwrap_or("默认环境").to_string(),
                username: raw_acc.get("username").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                password: raw_acc.get("password").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                website: raw_acc.get("website").and_then(|v| v.as_str()).unwrap_or("").to_string(),
            }];
        }
        let input = normalize_account_input(AccountInput {
            name: acc.name.clone(),
            group: acc.group.clone(),
            environments: acc.environments.clone(),
            notes: acc.notes.clone(),
        })?;
        acc.name = input.name;
        acc.group = input.group;
        acc.environments = input.environments;
        acc.notes = input.notes;
        if acc.created_at.is_empty() {
            acc.created_at = now_iso();
        }
        if acc.updated_at.is_empty() {
            acc.updated_at = now_iso();
        }
    }

    // accountOrder cleanup + append missing sorted by updatedAt desc
    let valid_ids: HashSet<&str> = vault.accounts.iter().map(|a| a.id.as_str()).collect();
    let mut seen_order = HashSet::new();
    vault.account_order.retain(|id| valid_ids.contains(id.as_str()) && seen_order.insert(id.clone()));
    let mut missing: Vec<Account> = vault
        .accounts
        .iter()
        .filter(|a| !seen_order.contains(&a.id))
        .cloned()
        .collect();
    missing.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    vault.account_order.extend(missing.into_iter().map(|a| a.id));

    let mut websites = Vec::new();
    let mut seen_w = HashSet::new();
    let raw_websites_len = vault.websites.len();
    if raw_websites_len > MAX_WEBSITES {
        return Err(invalid("网站数量超过上限。"));
    }
    let raw_websites = value.get("websites").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    for (wi, w) in std::mem::take(&mut vault.websites).into_iter().enumerate() {
        if !seen_w.insert(w.id.clone()) || w.id.len() < 8 {
            return Err(invalid("保险库中存在重复网站。"));
        }
        let raw_w = raw_websites.get(wi).cloned().unwrap_or(serde_json::json!({}));
        let raw_url = raw_w.get("url").and_then(|v| v.as_str()).unwrap_or(&w.url).to_string();
        let mut nw = normalize_website_input(WebsiteInput {
            title: w.title,
            url: raw_url,
            purpose: w.purpose,
        })?;
        nw.id = w.id;
        nw.created_at = w.created_at;
        nw.updated_at = w.updated_at;
        websites.push(nw);
    }
    vault.websites = websites;

    let mut groups = Vec::new();
    let mut seen_g = HashSet::new();
    for g in vault.groups {
        let g = validate_text(&g, "分组名称", 60, true, true)?;
        let key = g.to_lowercase();
        if !seen_g.contains(&key) {
            seen_g.insert(key);
            groups.push(g);
        }
    }
    for acc in &vault.accounts {
        if !acc.group.is_empty() && !seen_g.contains(&acc.group.to_lowercase()) {
            seen_g.insert(acc.group.to_lowercase());
            groups.push(acc.group.clone());
        }
    }
    sort_zh_like(&mut groups);
    vault.groups = groups;

    if vault.todos.len() > MAX_TODOS || vault.memos.len() > MAX_MEMOS || vault.configs.len() > MAX_CONFIGS {
        return Err(invalid("条目数量超过上限。"));
    }
    for todo in &mut vault.todos {
        let n = normalize_todo_input(TodoInput {
            title: todo.title.clone(),
            notes: todo.notes.clone(),
            priority: todo.priority.clone(),
            due_date: todo.due_date.clone(),
        })?;
        todo.title = n.title;
        todo.notes = n.notes;
        todo.priority = n.priority;
        todo.due_date = n.due_date;
    }
    Ok(vault)
}

fn sort_zh_like(items: &mut Vec<String>) {
    items.sort_by(|a, b| a.cmp(b));
}

pub struct VaultSession {
    pub vault_path: PathBuf,
    pub key: Option<Vec<u8>>,
    pub salt: Vec<u8>,
    pub vault: Vault,
}

impl VaultSession {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            vault_path: data_dir.join("vault.json"),
            key: None,
            salt: Vec::new(),
            vault: Vault::default(),
        }
    }

    pub fn exists(&self) -> bool {
        self.vault_path.exists()
    }

    pub fn is_unlocked(&self) -> bool {
        self.key.is_some()
    }

    pub fn require_unlocked(&self) -> VaultResult<()> {
        if !self.is_unlocked() {
            Err(invalid("保险库已锁定，请先输入主密码。"))
        } else {
            Ok(())
        }
    }

    pub fn lock(&mut self) {
        if let Some(mut key) = self.key.take() {
            for b in &mut key {
                *b = 0;
            }
        }
        self.salt.clear();
        self.vault = Vault::default();
    }

    pub fn session_key_base64(&self) -> VaultResult<String> {
        let key = self.key.as_ref().ok_or_else(|| invalid("保险库未解锁。"))?;
        Ok(B64.encode(key))
    }

    pub fn unlock_with_key_base64(&mut self, key_b64: &str) -> VaultResult<()> {
        let key = B64.decode(key_b64).map_err(|_| invalid("解锁凭据无效。"))?;
        self.unlock_with_session_key(&key)
    }

    pub fn unlock_with_session_key(&mut self, key: &[u8]) -> VaultResult<()> {
        if key.len() != KEY_BYTES {
            return Err(invalid("解锁凭据无效。"));
        }
        let raw = read_bounded(&self.vault_path)?;
        let (_iv, salt, _tag, _data) = parse_envelope(&raw)?;
        let vault = decrypt_with_key(&raw, key)?;
        self.lock();
        self.key = Some(key.to_vec());
        self.salt = salt;
        self.vault = vault;
        Ok(())
    }

    pub fn create(&mut self, password: &str) -> VaultResult<()> {
        if self.exists() {
            return Err(invalid("本地已经存在保险库。"));
        }
        let normalized = validate_password(password)?;
        let mut salt = vec![0u8; SALT_BYTES];
        rand::rngs::OsRng.fill_bytes(&mut salt);
        let key = derive_key(&normalized, &salt)?;
        let vault = Vault::default();
        let data = encrypt_vault(&vault, &key, &salt)?;
        atomic_write(&self.vault_path, &data)?;
        self.lock();
        self.key = Some(key);
        self.salt = salt;
        self.vault = vault;
        Ok(())
    }

    pub fn unlock(&mut self, password: &str) -> VaultResult<()> {
        let normalized = validate_password(password)?;
        let raw = read_bounded(&self.vault_path)?;
        let (_iv, salt, _tag, _data) = parse_envelope(&raw)?;
        let key = derive_key(&normalized, &salt)?;
        let vault = decrypt_with_key(&raw, &key)?;
        self.lock();
        self.key = Some(key);
        self.salt = salt;
        self.vault = vault;
        Ok(())
    }

    fn persist(&mut self) -> VaultResult<()> {
        let key = self.key.as_ref().ok_or_else(|| invalid("保险库已锁定。"))?;
        let data = encrypt_vault(&self.vault, key, &self.salt)?;
        atomic_write(&self.vault_path, &data)
    }

    pub fn list_accounts(&self, query: Option<&str>) -> VaultResult<Vec<Account>> {
        self.require_unlocked()?;
        let needle = query.unwrap_or("").trim().to_lowercase();
        let order_map: HashMap<&str, usize> = self
            .vault
            .account_order
            .iter()
            .enumerate()
            .map(|(i, id)| (id.as_str(), i))
            .collect();
        let mut list: Vec<Account> = self
            .vault
            .accounts
            .iter()
            .filter(|a| {
                if needle.is_empty() {
                    return true;
                }
                let mut hay = vec![a.name.as_str(), a.notes.as_str(), a.group.as_str()];
                for env in &a.environments {
                    hay.extend([env.label.as_str(), env.username.as_str(), env.website.as_str()]);
                }
                hay.join("\n").to_lowercase().contains(&needle)
            })
            .cloned()
            .collect();
        list.sort_by_key(|a| order_map.get(a.id.as_str()).copied().unwrap_or(usize::MAX));
        Ok(list)
    }

    pub fn create_account(&mut self, input: AccountInput) -> VaultResult<Vec<Account>> {
        self.require_unlocked()?;
        if self.vault.accounts.len() >= MAX_ACCOUNTS {
            return Err(invalid("账号数量已达到上限。"));
        }
        let input = normalize_account_input(input)?;
        let now = now_iso();
        let id = Uuid::new_v4().to_string();
        let acc = Account {
            id: id.clone(),
            name: input.name,
            group: input.group.clone(),
            environments: input.environments,
            notes: input.notes,
            created_at: now.clone(),
            updated_at: now,
        };
        self.vault.accounts.push(acc);
        self.vault.account_order.insert(0, id);
        if !input.group.is_empty() && !self.vault.groups.iter().any(|g| g.eq_ignore_ascii_case(&input.group) || g.to_lowercase() == input.group.to_lowercase()) {
            self.vault.groups.push(input.group);
            sort_zh_like(&mut self.vault.groups);
        }
        self.persist()?;
        self.list_accounts(None)
    }

    pub fn update_account(&mut self, id: &str, input: AccountInput) -> VaultResult<Vec<Account>> {
        self.require_unlocked()?;
        let idx = self.vault.accounts.iter().position(|a| a.id == id).ok_or_else(|| invalid("没有找到这个账号。"))?;
        let input = normalize_account_input(input)?;
        let now = now_iso();
        let group = input.group.clone();
        let created_at = self.vault.accounts[idx].created_at.clone();
        self.vault.accounts[idx] = Account {
            id: id.to_string(),
            name: input.name,
            group: group.clone(),
            environments: input.environments,
            notes: input.notes,
            created_at,
            updated_at: now,
        };
        if !group.is_empty() && !self.vault.groups.iter().any(|g| g.to_lowercase() == group.to_lowercase()) {
            self.vault.groups.push(group);
            sort_zh_like(&mut self.vault.groups);
        }
        self.persist()?;
        self.list_accounts(None)
    }

    pub fn delete_account(&mut self, id: &str) -> VaultResult<Vec<Account>> {
        self.require_unlocked()?;
        let before = self.vault.accounts.len();
        self.vault.accounts.retain(|a| a.id != id);
        self.vault.account_order.retain(|aid| aid != id);
        if self.vault.accounts.len() == before {
            return Err(invalid("没有找到这个账号。"));
        }
        self.persist()?;
        self.list_accounts(None)
    }

    pub fn reorder_accounts(&mut self, ordered_ids: &[String]) -> VaultResult<Vec<Account>> {
        self.require_unlocked()?;
        let by_id: HashMap<&str, Account> = self.vault.accounts.iter().map(|a| (a.id.as_str(), a.clone())).collect();
        let mut seen = HashSet::new();
        let mut positions = Vec::new();
        for (idx, acc) in self.vault.accounts.iter().enumerate() {
            if ordered_ids.contains(&acc.id) {
                positions.push(idx);
            }
        }
        let mut next = self.vault.accounts.clone();
        let mut cursor = 0;
        for id in ordered_ids {
            if !by_id.contains_key(id.as_str()) || !seen.insert(id.clone()) {
                return Err(invalid("账号排序数据无效。"));
            }
            next[positions[cursor]] = by_id[id.as_str()].clone();
            cursor += 1;
        }
        self.vault.accounts = next;
        self.persist()?;
        self.list_accounts(None)
    }

    pub fn list_groups(&self) -> VaultResult<Vec<GroupSummary>> {
        self.require_unlocked()?;
        let mut names = self.vault.groups.clone();
        for acc in &self.vault.accounts {
            if !acc.group.is_empty() && !names.iter().any(|g| g.to_lowercase() == acc.group.to_lowercase()) {
                names.push(acc.group.clone());
            }
        }
        sort_zh_like(&mut names);
        Ok(names
            .into_iter()
            .map(|name| {
                let count = self.vault.accounts.iter().filter(|a| a.group.to_lowercase() == name.to_lowercase()).count();
                GroupSummary { name, count }
            })
            .collect())
    }

    pub fn create_group(&mut self, name: &str) -> VaultResult<Vec<GroupSummary>> {
        self.require_unlocked()?;
        let name = validate_text(name, "分组名称", 60, true, true)?;
        if self.vault.groups.len() >= MAX_GROUPS && !self.vault.groups.iter().any(|g| g.to_lowercase() == name.to_lowercase()) {
            return Err(invalid("分组数量超过上限。"));
        }
        if !self.vault.groups.iter().any(|g| g.to_lowercase() == name.to_lowercase()) {
            self.vault.groups.push(name);
            sort_zh_like(&mut self.vault.groups);
            self.persist()?;
        }
        self.list_groups()
    }

    pub fn rename_group(&mut self, name: &str, next_name: &str) -> VaultResult<Vec<GroupSummary>> {
        self.require_unlocked()?;
        let old_key = name.to_lowercase();
        let next_name = validate_text(next_name, "分组名称", 60, true, true)?;
        if !self.vault.groups.iter().any(|g| g.to_lowercase() == old_key) {
            return Err(invalid("没有找到这个分组。"));
        }
        for g in &mut self.vault.groups {
            if g.to_lowercase() == old_key {
                *g = next_name.clone();
            }
        }
        for acc in &mut self.vault.accounts {
            if acc.group.to_lowercase() == old_key {
                acc.group = next_name.clone();
            }
        }
        self.vault.groups.sort();
        self.vault.groups.dedup_by(|a, b| a.to_lowercase() == b.to_lowercase());
        self.vault.groups.retain(|g| !g.is_empty());
        sort_zh_like(&mut self.vault.groups);
        self.persist()?;
        self.list_groups()
    }

    pub fn delete_group(&mut self, name: &str) -> VaultResult<Vec<GroupSummary>> {
        self.require_unlocked()?;
        let key = name.to_lowercase();
        self.vault.groups.retain(|g| g.to_lowercase() != key);
        for acc in &mut self.vault.accounts {
            if acc.group.to_lowercase() == key {
                acc.group = String::new();
            }
        }
        self.persist()?;
        self.list_groups()
    }

    pub fn list_websites(&self) -> VaultResult<Vec<Website>> {
        self.require_unlocked()?;
        Ok(self.vault.websites.clone())
    }

    pub fn create_website(&mut self, input: WebsiteInput) -> VaultResult<Vec<Website>> {
        self.require_unlocked()?;
        if self.vault.websites.len() >= MAX_WEBSITES {
            return Err(invalid("网站数量已达到上限。"));
        }
        let now = now_iso();
        let mut w = normalize_website_input(input)?;
        w.id = Uuid::new_v4().to_string();
        w.created_at = now.clone();
        w.updated_at = now;
        self.vault.websites.insert(0, w);
        self.persist()?;
        Ok(self.vault.websites.clone())
    }

    pub fn update_website(&mut self, id: &str, input: WebsiteInput) -> VaultResult<Vec<Website>> {
        self.require_unlocked()?;
        let idx = self.vault.websites.iter().position(|w| w.id == id).ok_or_else(|| invalid("没有找到这个网站。"))?;
        let created_at = self.vault.websites[idx].created_at.clone();
        let mut w = normalize_website_input(input)?;
        w.id = id.to_string();
        w.created_at = created_at;
        w.updated_at = now_iso();
        self.vault.websites[idx] = w;
        self.persist()?;
        Ok(self.vault.websites.clone())
    }

    pub fn delete_website(&mut self, id: &str) -> VaultResult<Vec<Website>> {
        self.require_unlocked()?;
        let before = self.vault.websites.len();
        self.vault.websites.retain(|w| w.id != id);
        if self.vault.websites.len() == before {
            return Err(invalid("没有找到这个网站。"));
        }
        self.persist()?;
        Ok(self.vault.websites.clone())
    }

    pub fn list_todos(&self) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        Ok(self.vault.todos.clone())
    }

    pub fn create_todo(&mut self, input: TodoInput) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        if self.vault.todos.len() >= MAX_TODOS {
            return Err(invalid("待办事项数量已达到上限。"));
        }
        let now = now_iso();
        let mut t = normalize_todo_input(input)?;
        t.id = Uuid::new_v4().to_string();
        t.created_at = now.clone();
        t.updated_at = now;
        self.vault.todos.insert(0, t);
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn update_todo(&mut self, id: &str, input: TodoInput) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        let idx = self.vault.todos.iter().position(|t| t.id == id).ok_or_else(|| invalid("没有找到这个待办事项。"))?;
        let existing = self.vault.todos[idx].clone();
        let mut t = normalize_todo_input(input)?;
        t.id = id.to_string();
        t.created_at = existing.created_at;
        t.completed = existing.completed;
        t.completed_at = existing.completed_at;
        t.updated_at = now_iso();
        self.vault.todos[idx] = t;
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn toggle_todo(&mut self, id: &str) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        let idx = self.vault.todos.iter().position(|t| t.id == id).ok_or_else(|| invalid("没有找到这个待办事项。"))?;
        let now = now_iso();
        let completed = !self.vault.todos[idx].completed;
        self.vault.todos[idx].completed = completed;
        self.vault.todos[idx].completed_at = if completed { now.clone() } else { String::new() };
        self.vault.todos[idx].updated_at = now;
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn delete_todo(&mut self, id: &str) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        let before = self.vault.todos.len();
        self.vault.todos.retain(|t| t.id != id);
        if self.vault.todos.len() == before {
            return Err(invalid("没有找到这个待办事项。"));
        }
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn clear_completed_todos(&mut self) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        self.vault.todos.retain(|t| !t.completed);
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn reorder_todos(&mut self, ordered_ids: &[String]) -> VaultResult<Vec<Todo>> {
        self.require_unlocked()?;
        if ordered_ids.is_empty() || ordered_ids.len() > self.vault.todos.len() {
            return Err(invalid("待办排序数据不完整。"));
        }
        let by_id: HashMap<&str, Todo> = self.vault.todos.iter().map(|t| (t.id.as_str(), t.clone())).collect();
        let mut seen = HashSet::new();
        for id in ordered_ids {
            if !by_id.contains_key(id.as_str()) || !seen.insert(id.clone()) {
                return Err(invalid("待办排序数据无效。"));
            }
        }
        let positions: Vec<usize> = self
            .vault
            .todos
            .iter()
            .enumerate()
            .filter(|(_, t)| seen.contains(t.id.as_str()))
            .map(|(i, _)| i)
            .collect();
        let mut next = self.vault.todos.clone();
        for (idx, pos) in positions.iter().enumerate() {
            next[*pos] = by_id[ordered_ids[idx].as_str()].clone();
        }
        self.vault.todos = next;
        self.persist()?;
        Ok(self.vault.todos.clone())
    }

    pub fn list_memos(&self, query: Option<&str>) -> VaultResult<Vec<Memo>> {
        self.require_unlocked()?;
        let needle = query.unwrap_or("").trim().to_lowercase();
        let mut list: Vec<Memo> = self.vault.memos.clone();
        list.sort_by(|a, b| {
            if a.pinned != b.pinned {
                return if a.pinned { std::cmp::Ordering::Less } else { std::cmp::Ordering::Greater };
            }
            b.updated_at.cmp(&a.updated_at)
        });
        if !needle.is_empty() {
            list.retain(|m| m.title.to_lowercase().contains(&needle) || m.content.to_lowercase().contains(&needle));
        }
        Ok(list)
    }

    pub fn create_memo(&mut self, input: MemoInput) -> VaultResult<Vec<Memo>> {
        self.require_unlocked()?;
        if self.vault.memos.len() >= MAX_MEMOS {
            return Err(invalid("备忘录数量已达到上限。"));
        }
        let input = normalize_memo_input(input)?;
        let now = now_iso();
        let memo = Memo {
            id: Uuid::new_v4().to_string(),
            title: input.title,
            content: input.content,
            pinned: input.pinned,
            created_at: now.clone(),
            updated_at: now,
        };
        self.vault.memos.insert(0, memo);
        self.persist()?;
        self.list_memos(None)
    }

    pub fn update_memo(&mut self, id: &str, input: MemoInput) -> VaultResult<Vec<Memo>> {
        self.require_unlocked()?;
        let idx = self.vault.memos.iter().position(|m| m.id == id).ok_or_else(|| invalid("没有找到这条备忘录。"))?;
        let input = normalize_memo_input(input)?;
        let created_at = self.vault.memos[idx].created_at.clone();
        self.vault.memos[idx] = Memo {
            id: id.to_string(),
            title: input.title,
            content: input.content,
            pinned: input.pinned,
            created_at,
            updated_at: now_iso(),
        };
        self.persist()?;
        self.list_memos(None)
    }

    pub fn delete_memo(&mut self, id: &str) -> VaultResult<Vec<Memo>> {
        self.require_unlocked()?;
        let before = self.vault.memos.len();
        self.vault.memos.retain(|m| m.id != id);
        if self.vault.memos.len() == before {
            return Err(invalid("没有找到这条备忘录。"));
        }
        self.persist()?;
        self.list_memos(None)
    }

    pub fn list_configs(&self, query: Option<&str>) -> VaultResult<Vec<ConfigItem>> {
        self.require_unlocked()?;
        let needle = query.unwrap_or("").trim().to_lowercase();
        let mut list: Vec<ConfigItem> = self.vault.configs.clone();
        list.sort_by(|a, b| {
            if a.pinned != b.pinned {
                return if a.pinned { std::cmp::Ordering::Less } else { std::cmp::Ordering::Greater };
            }
            b.updated_at.cmp(&a.updated_at)
        });
        if !needle.is_empty() {
            list.retain(|c| {
                c.key.to_lowercase().contains(&needle)
                    || c.value.to_lowercase().contains(&needle)
                    || c.note.to_lowercase().contains(&needle)
            });
        }
        Ok(list)
    }

    pub fn create_config(&mut self, input: ConfigInput) -> VaultResult<Vec<ConfigItem>> {
        self.require_unlocked()?;
        if self.vault.configs.len() >= MAX_CONFIGS {
            return Err(invalid("配置项数量已达到上限。"));
        }
        let input = normalize_config_input(input)?;
        let now = now_iso();
        let item = ConfigItem {
            id: Uuid::new_v4().to_string(),
            key: input.key,
            value: input.value,
            note: input.note,
            pinned: input.pinned,
            created_at: now.clone(),
            updated_at: now,
        };
        self.vault.configs.insert(0, item);
        self.persist()?;
        self.list_configs(None)
    }

    pub fn update_config(&mut self, id: &str, input: ConfigInput) -> VaultResult<Vec<ConfigItem>> {
        self.require_unlocked()?;
        let idx = self.vault.configs.iter().position(|c| c.id == id).ok_or_else(|| invalid("没有找到这条配置项。"))?;
        let input = normalize_config_input(input)?;
        let created_at = self.vault.configs[idx].created_at.clone();
        self.vault.configs[idx] = ConfigItem {
            id: id.to_string(),
            key: input.key,
            value: input.value,
            note: input.note,
            pinned: input.pinned,
            created_at,
            updated_at: now_iso(),
        };
        self.persist()?;
        self.list_configs(None)
    }

    pub fn delete_config(&mut self, id: &str) -> VaultResult<Vec<ConfigItem>> {
        self.require_unlocked()?;
        let before = self.vault.configs.len();
        self.vault.configs.retain(|c| c.id != id);
        if self.vault.configs.len() == before {
            return Err(invalid("没有找到这条配置项。"));
        }
        self.persist()?;
        self.list_configs(None)
    }

    pub fn change_password(&mut self, current: &str, next: &str) -> VaultResult<()> {
        self.require_unlocked()?;
        let current = validate_password(current)?;
        let next = validate_password(next)?;
        let candidate = derive_key(&current, &self.salt)?;
        if self.key.as_ref() != Some(&candidate) {
            return Err(invalid("当前主密码不正确。"));
        }
        let new_salt: Vec<u8> = (0..SALT_BYTES).map(|_| rand::random::<u8>()).collect();
        let new_key = derive_key(&next, &new_salt)?;
        self.salt = new_salt;
        self.key = Some(new_key);
        self.persist()
    }

    pub fn export_backup(&self, destination: &Path) -> VaultResult<()> {
        self.require_unlocked()?;
        if destination == self.vault_path {
            return Err(invalid("请选择其他位置保存备份。"));
        }
        let raw = read_bounded(&self.vault_path)?;
        atomic_write(destination, &raw)
    }

    pub fn import_backup(&mut self, source: &Path, password: &str) -> VaultResult<()> {
        let raw = read_bounded(source)?;
        let normalized = validate_password(password)?;
        let (_iv, salt, _tag, _data) = parse_envelope(&raw)?;
        let key = derive_key(&normalized, &salt)?;
        let vault = decrypt_with_key(&raw, &key)?;
        atomic_write(&self.vault_path, &raw)?;
        self.lock();
        self.key = Some(key);
        self.salt = salt;
        self.vault = vault;
        Ok(())
    }
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
pub struct WebsiteInput {
    pub title: String,
    pub url: String,
    pub purpose: String,
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
pub struct TodoInput {
    pub title: String,
    pub notes: String,
    pub priority: String,
    #[serde(rename = "dueDate")]
    pub due_date: String,
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
pub struct MemoInput {
    pub title: String,
    pub content: String,
    pub pinned: bool,
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
pub struct ConfigInput {
    pub key: String,
    pub value: String,
    pub note: String,
    pub pinned: bool,
}

fn normalize_account_input(input: AccountInput) -> VaultResult<AccountInput> {
    let name = validate_text(&input.name, "账号名称", 120, true, true)?;
    let group = validate_text(&input.group, "分组名称", 60, false, true)?;
    let notes = validate_text(&input.notes, "备注", 6000, false, true)?;
    if input.environments.is_empty() || input.environments.len() > MAX_ENVIRONMENTS {
        return Err(invalid(format!("每个账号需要 1–{} 个环境。", MAX_ENVIRONMENTS)));
    }
    let mut labels = HashSet::new();
    let mut ids = HashSet::new();
    let mut envs = Vec::new();
    for env in input.environments {
        let id = if env.id.trim().is_empty() {
            Uuid::new_v4().to_string()
        } else {
            let id = env.id.trim().to_string();
            if id.len() < 4 || id.len() > 80 {
                return Err(invalid("环境 ID 格式不正确。"));
            }
            id
        };
        if !ids.insert(id.clone()) {
            return Err(invalid("环境 ID 不能重复。"));
        }
        let label = validate_text(&env.label, "环境名称", 80, false, true)?;
        if !label.is_empty() && !labels.insert(label.to_lowercase()) {
            return Err(invalid("同一账号下的环境名称不能重复。"));
        }
        envs.push(Environment {
            id,
            label,
            username: validate_text(&env.username, "用户名", 300, false, true)?,
            password: validate_text(&env.password, "密码", 4096, false, false)?,
            website: validate_text(&env.website, "网站", 600, false, true)?,
        });
    }
    Ok(AccountInput {
        name,
        group,
        environments: envs,
        notes,
    })
}

fn normalize_website_input(input: WebsiteInput) -> VaultResult<Website> {
    let title = validate_text(&input.title, "网站标题", 120, true, true)?;
    let purpose = validate_text(&input.purpose, "网站用途", 2000, false, true)?;
    let raw = validate_text(&input.url, "网站链接", 2048, true, true)?;
    let url = if raw.contains("://") {
        raw
    } else {
        format!("https://{}", raw)
    };
    if !(url.starts_with("http://") || url.starts_with("https://")) || url.len() < 10 {
        return Err(invalid("请输入有效的网站链接。"));
    }
    Ok(Website {
        id: String::new(),
        title,
        url,
        purpose,
        created_at: String::new(),
        updated_at: String::new(),
    })
}

fn normalize_todo_input(input: TodoInput) -> VaultResult<Todo> {
    let priority = if input.priority.trim().is_empty() {
        "medium".to_string()
    } else {
        input.priority.trim().to_string()
    };
    if !matches!(priority.as_str(), "high" | "medium" | "low") {
        return Err(invalid("优先级只支持 high、medium 或 low。"));
    }
    let due_date = validate_text(&input.due_date, "截止日期", 10, false, true)?;
    if !due_date.is_empty() {
        let valid = due_date.len() == 10
            && due_date.bytes().enumerate().all(|(i, b)| {
                if i == 4 || i == 7 { b == b'-' } else { b.is_ascii_digit() }
            });
        if !valid {
            return Err(invalid("截止日期不是有效日期。"));
        }
    }
    Ok(Todo {
        id: String::new(),
        title: validate_text(&input.title, "待办标题", 200, true, true)?,
        notes: validate_text(&input.notes, "待办备注", 4000, false, true)?,
        priority,
        due_date,
        completed: false,
        completed_at: String::new(),
        created_at: String::new(),
        updated_at: String::new(),
    })
}

fn normalize_memo_input(input: MemoInput) -> VaultResult<MemoInput> {
    let title = validate_text(&input.title, "备忘录标题", 120, false, true)?;
    let content = validate_text(&input.content, "备忘录内容", MAX_MEMO_CONTENT, false, false)?;
    if title.is_empty() && content.trim().is_empty() {
        return Err(invalid("请填写备忘录内容。"));
    }
    Ok(MemoInput {
        title,
        content,
        pinned: input.pinned,
    })
}

fn normalize_config_input(input: ConfigInput) -> VaultResult<ConfigInput> {
    Ok(ConfigInput {
        key: validate_text(&input.key, "配置名称", 120, true, true)?,
        value: validate_text(&input.value, "配置值", MAX_CONFIG_VALUE, true, true)?,
        note: validate_text(&input.note, "配置说明", 500, false, true)?,
        pinned: input.pinned,
    })
}

// ---------- C FFI for SwiftUI bridge ----------

use std::ffi::CStr;
use std::os::raw::c_char;
use std::sync::{Mutex, OnceLock};

fn global_session() -> &'static Mutex<VaultSession> {
    static SESSION: OnceLock<Mutex<VaultSession>> = OnceLock::new();
    SESSION.get_or_init(|| {
        let dir = std::env::var("COFFER_DATA_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|_| {
                let home = std::env::var("HOME").unwrap_or_else(|_| "/".to_string());
                PathBuf::from(home).join("Library/Application Support/Acount")
            });
        Mutex::new(VaultSession::new(&dir))
    })
}

#[repr(C)]
pub struct CofferBuffer {
    pub ptr: *mut u8,
    pub len: usize,
}

fn ok_json<T: Serialize>(value: &T) -> CofferBuffer {
    let json = serde_json::to_vec(value).unwrap_or_else(|_| b"{}".to_vec());
    into_c_buffer(json)
}

fn err_json(msg: &str) -> CofferBuffer {
    let payload = serde_json::json!({ "ok": false, "error": msg });
    into_c_buffer(serde_json::to_vec(&payload).unwrap_or_default())
}

fn wrap_json<T: Serialize>(res: VaultResult<T>) -> CofferBuffer {
    match res {
        Ok(value) => {
            let payload = serde_json::json!({ "ok": true, "data": value });
            into_c_buffer(serde_json::to_vec(&payload).unwrap_or_default())
        }
        Err(e) => err_json(&e.to_string()),
    }
}

fn into_c_buffer(bytes: Vec<u8>) -> CofferBuffer {
    let mut boxed = bytes.into_boxed_slice();
    let ptr = boxed.as_mut_ptr();
    let len = boxed.len();
    std::mem::forget(boxed);
    CofferBuffer { ptr, len }
}

#[no_mangle]
pub extern "C" fn coffer_free_buffer(buf: CofferBuffer) {
    if !buf.ptr.is_null() && buf.len > 0 {
        unsafe {
            drop(Box::from_raw(std::slice::from_raw_parts_mut(buf.ptr, buf.len)));
        }
    }
}

unsafe fn cstr_opt<'a>(ptr: *const c_char) -> Option<&'a str> {
    if ptr.is_null() {
        None
    } else {
        CStr::from_ptr(ptr).to_str().ok()
    }
}

unsafe fn cstr_path(ptr: *const c_char) -> PathBuf {
    cstr_opt(ptr).map(PathBuf::from).unwrap_or_default()
}

#[no_mangle]
pub extern "C" fn coffer_status() -> CofferBuffer {
    let session = global_session().lock().unwrap();
    wrap_json(Ok(serde_json::json!({ "exists": session.exists(), "unlocked": session.is_unlocked() })))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create(password: *const c_char) -> CofferBuffer {
    let pw = cstr_opt(password).unwrap_or("");
    wrap_json(global_session().lock().unwrap().create(pw))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_unlock(password: *const c_char) -> CofferBuffer {
    let pw = cstr_opt(password).unwrap_or("");
    wrap_json(global_session().lock().unwrap().unlock(pw))
}

#[no_mangle]
pub extern "C" fn coffer_lock() -> CofferBuffer {
    global_session().lock().unwrap().lock();
    ok_json(&serde_json::json!(true))
}

#[no_mangle]
pub extern "C" fn coffer_session_key() -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().session_key_base64())
}

#[no_mangle]
pub unsafe extern "C" fn coffer_unlock_with_key(key_b64: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().unlock_with_key_base64(cstr_opt(key_b64).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_list_accounts(query: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_accounts(cstr_opt(query)))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_account(json: *const c_char) -> CofferBuffer {
    let s = global_session();
    let mut session = s.lock().unwrap();
    let input: Result<AccountInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(session.create_account(i)),
        Err(_) => err_json("账号数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_update_account(id: *const c_char, json: *const c_char) -> CofferBuffer {
    let s = global_session();
    let mut session = s.lock().unwrap();
    let input: Result<AccountInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(session.update_account(cstr_opt(id).unwrap_or(""), i)),
        Err(_) => err_json("账号数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_account(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_account(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_reorder_accounts(json_ids: *const c_char) -> CofferBuffer {
    let ids: Result<Vec<String>, _> = serde_json::from_str(cstr_opt(json_ids).unwrap_or("[]"));
    match ids {
        Ok(list) => wrap_json(global_session().lock().unwrap().reorder_accounts(&list)),
        Err(_) => err_json("排序数据无效。"),
    }
}

#[no_mangle]
pub extern "C" fn coffer_list_groups() -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_groups())
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_group(name: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().create_group(cstr_opt(name).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_rename_group(name: *const c_char, next: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().rename_group(cstr_opt(name).unwrap_or(""), cstr_opt(next).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_group(name: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_group(cstr_opt(name).unwrap_or("")))
}

#[no_mangle]
pub extern "C" fn coffer_list_websites() -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_websites())
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_website(json: *const c_char) -> CofferBuffer {
    let input: Result<WebsiteInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().create_website(i)),
        Err(_) => err_json("网站数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_update_website(id: *const c_char, json: *const c_char) -> CofferBuffer {
    let input: Result<WebsiteInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().update_website(cstr_opt(id).unwrap_or(""), i)),
        Err(_) => err_json("网站数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_website(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_website(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub extern "C" fn coffer_list_todos() -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_todos())
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_todo(json: *const c_char) -> CofferBuffer {
    let input: Result<TodoInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().create_todo(i)),
        Err(_) => err_json("待办数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_update_todo(id: *const c_char, json: *const c_char) -> CofferBuffer {
    let input: Result<TodoInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().update_todo(cstr_opt(id).unwrap_or(""), i)),
        Err(_) => err_json("待办数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_toggle_todo(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().toggle_todo(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_todo(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_todo(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub extern "C" fn coffer_clear_completed_todos() -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().clear_completed_todos())
}

#[no_mangle]
pub unsafe extern "C" fn coffer_reorder_todos(json_ids: *const c_char) -> CofferBuffer {
    let ids: Result<Vec<String>, _> = serde_json::from_str(cstr_opt(json_ids).unwrap_or("[]"));
    match ids {
        Ok(list) => wrap_json(global_session().lock().unwrap().reorder_todos(&list)),
        Err(_) => err_json("待办排序数据无效。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_list_memos(query: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_memos(cstr_opt(query)))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_memo(json: *const c_char) -> CofferBuffer {
    let input: Result<MemoInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().create_memo(i)),
        Err(_) => err_json("备忘录数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_update_memo(id: *const c_char, json: *const c_char) -> CofferBuffer {
    let input: Result<MemoInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().update_memo(cstr_opt(id).unwrap_or(""), i)),
        Err(_) => err_json("备忘录数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_memo(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_memo(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_list_configs(query: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().list_configs(cstr_opt(query)))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_create_config(json: *const c_char) -> CofferBuffer {
    let input: Result<ConfigInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().create_config(i)),
        Err(_) => err_json("配置项数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_update_config(id: *const c_char, json: *const c_char) -> CofferBuffer {
    let input: Result<ConfigInput, _> = serde_json::from_str(cstr_opt(json).unwrap_or("{}"));
    match input {
        Ok(i) => wrap_json(global_session().lock().unwrap().update_config(cstr_opt(id).unwrap_or(""), i)),
        Err(_) => err_json("配置项数据格式不正确。"),
    }
}

#[no_mangle]
pub unsafe extern "C" fn coffer_delete_config(id: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().delete_config(cstr_opt(id).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_change_password(current: *const c_char, next: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().change_password(cstr_opt(current).unwrap_or(""), cstr_opt(next).unwrap_or("")))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_export_backup(dest: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().export_backup(&cstr_path(dest)))
}

#[no_mangle]
pub unsafe extern "C" fn coffer_import_backup(source: *const c_char, password: *const c_char) -> CofferBuffer {
    wrap_json(global_session().lock().unwrap().import_backup(&cstr_path(source), cstr_opt(password).unwrap_or("")))
}

#[no_mangle]
pub extern "C" fn coffer_today_local() -> CofferBuffer {
    wrap_json(Ok(today_local_string()))
}
