# Data Model: SheetSearch Portal — DATA TASK SEARCH (`gid=146305735`)

## Target Sheet & Tab
- **Spreadsheet**: `TRACUUNHANH` (`1nemzZMSi7Gv032YewO1XzEb62v0j26BfWeY4YSD-7Kg`)
- **Tab**: `DATA  TASK SEARCH` (`gid=146305735`, 585+ rows, Header Row 1)

## Observed Schema (`7` columns)

| Column | Role | Observed Values / Format |
|--------|------|--------------------------|
| `ID` | Mã số thứ tự bản ghi | `"1"` .. `"531"` |
| `Funtion` | Phân hệ chính | `"CAB"`, `"IFE"` |
| `TYPE2` | Hạng mục / Hệ thống | `"ATT SEAT"`, `"NÔI"`, `"PAX SEAT"`, ... |
| `A/C` | Dòng tàu bay | `"A350"`, `"A321"`, `"B787"`, `"ATR72"` |
| `CONTENT` | Nội dung công việc / Mô tả | Tiếng Anh & Tiếng Việt (vd: `"THAY THẾ NÔI"`, `"Cabin Attendant Seat Description and operation"`) |
| `TASK` | Mã tài liệu / Task reference | `"SD A350-..."`, `"AMM A321 ..."`, `"DMC-B787-..."`, `"MNT-SOP-P58.4"`, `"ATR-A-..."` |
| `CAT` | Cấp độ / Hệ thống IFE | `"CAB-LV1"`, `"CAB-LV2"`, `"DMPES-LV1"`, `"THALES AVANT - LV1"`, `"eFX-LV1"`, ... |
