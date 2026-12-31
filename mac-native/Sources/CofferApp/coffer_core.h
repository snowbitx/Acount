#ifndef COFFER_CORE_H
#define COFFER_CORE_H

#include <stddef.h>
#include <stdint.h>

typedef struct CofferBuffer {
    uint8_t *ptr;
    size_t len;
} CofferBuffer;

void coffer_free_buffer(CofferBuffer buf);
CofferBuffer coffer_status(void);
CofferBuffer coffer_create(const char *password);
CofferBuffer coffer_unlock(const char *password);
CofferBuffer coffer_lock(void);
CofferBuffer coffer_session_key(void);
CofferBuffer coffer_unlock_with_key(const char *key_b64);
CofferBuffer coffer_list_accounts(const char *query);
CofferBuffer coffer_create_account(const char *json);
CofferBuffer coffer_update_account(const char *id, const char *json);
CofferBuffer coffer_delete_account(const char *id);
CofferBuffer coffer_reorder_accounts(const char *ids);
CofferBuffer coffer_list_groups(void);
CofferBuffer coffer_create_group(const char *name);
CofferBuffer coffer_rename_group(const char *name, const char *next);
CofferBuffer coffer_delete_group(const char *name);
CofferBuffer coffer_list_websites(void);
CofferBuffer coffer_create_website(const char *json);
CofferBuffer coffer_update_website(const char *id, const char *json);
CofferBuffer coffer_delete_website(const char *id);
CofferBuffer coffer_list_todos(void);
CofferBuffer coffer_create_todo(const char *json);
CofferBuffer coffer_update_todo(const char *id, const char *json);
CofferBuffer coffer_toggle_todo(const char *id);
CofferBuffer coffer_delete_todo(const char *id);
CofferBuffer coffer_clear_completed_todos(void);
CofferBuffer coffer_reorder_todos(const char *ids);
CofferBuffer coffer_list_memos(const char *query);
CofferBuffer coffer_create_memo(const char *json);
CofferBuffer coffer_update_memo(const char *id, const char *json);
CofferBuffer coffer_delete_memo(const char *id);
CofferBuffer coffer_list_configs(const char *query);
CofferBuffer coffer_create_config(const char *json);
CofferBuffer coffer_update_config(const char *id, const char *json);
CofferBuffer coffer_delete_config(const char *id);
CofferBuffer coffer_change_password(const char *current, const char *next);
CofferBuffer coffer_export_backup(const char *dest);
CofferBuffer coffer_import_backup(const char *src, const char *password);
CofferBuffer coffer_today_local(void);

#endif
