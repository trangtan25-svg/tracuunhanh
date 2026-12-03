# API Contract: Google Apps Script Web App (`Code.gs`)

## Base Endpoint
Deployed Google Apps Script Web App URL:
`https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`

## `GET` Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `"all" \| "search" \| "meta" \| "tabs" \| "health"` | `"all"` | Read actions |
| `gid` | `string` | `""` | Target sheet tab GID (e.g., `146305735` for `DATA  TASK SEARCH`, `1750926827` for `creat task`, `2097957767` for `DATA CONF`) |
| `tab` | `string` | `""` | Optional tab name fallback |

## `POST` Create Task (`creat task` — `gid=1750926827`)

Body JSON:
```json
{
  "action": "createTask",
  "gid": "1750926827",
  "data": {
    "AC": "A874",
    "Tài liệu": "AMM",
    "Loại công việc": "replaced",
    "Vị trí": "door 1l",
    "Nội dụng WO": "Check found fak door 1L opened",
    "Nội dung trả lời": "Replaced FAK i.a.w AMM ... tested OK."
  }
}
```

Success Response (`200 OK`):
```json
{
  "ok": true,
  "mode": "createTask",
  "tabName": "creat task",
  "gid": "1750926827",
  "row": {
    "_row": 3,
    "ID": "2",
    "AC": "A874",
    "Tài liệu": "AMM",
    "Loại công việc": "replaced",
    "Vị trí": "door 1l",
    "Nội dụng WO": "Check found fak door 1L opened",
    "Nội dung trả lời": "Replaced FAK i.a.w AMM ... tested OK."
  }
}
```
| `q` | `string` | `""` | Search keyword (used when `action=search`) |
| `col` | `string` | `"all"` | Specific column header name or `"all"` |
| `page` | `number` | `1` | 1-based page number (when `action=search`) |
| `pageSize` | `number` | `50` | Max records per page (1–200) |
| `refresh` | `"1" \| "0"` | `"0"` | If `"1"`, invalidates script cache (rate-limited by `LockService` + 10s cooldown) |
| `callback` | `string` | `""` | Optional JSONP callback name if browser CORS redirect requires JSONP fallback |

## Success Response (`200 OK`, `application/json`)

```json
{
  "ok": true,
  "mode": "all",
  "sheetTitle": "Kho Dữ Liệu Mẫu",
  "tabName": "Data",
  "headers": ["Mã", "Tên mục", "Phân loại", "Trạng thái", "Ghi chú"],
  "totalRows": 2,
  "cached": true,
  "updatedAt": "2026-12-03T03:30:00.000Z",
  "rows": [
    {
      "_row": 2,
      "Mã": "SP-001",
      "Tên mục": "Cảm biến áp suất",
      "Phân loại": "Thiết bị",
      "Trạng thái": "Sẵn sàng",
      "Ghi chú": "Kệ A2"
    }
  ]
}
```

## Error Response (`application/json`)

```json
{
  "ok": false,
  "error": "Không tìm thấy sheet tab được cấu hình."
}
```
