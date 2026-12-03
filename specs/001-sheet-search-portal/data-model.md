# Data Model: SheetSearch Portal

## Dynamic Record Model

Because the user's Google Sheet schema may contain any set of domain columns (e.g. Mã hàng, Tên sản phẩm, Danh mục, Vị trí, Số lượng, Ghi chú, Tài liệu, etc.), the system uses a dynamic schema derived from Row 1 of the target sheet.

### `SheetDataset`
| Field | Type | Description |
|-------|------|-------------|
| `ok` | `boolean` | API status flag |
| `sheetTitle` | `string` | Spreadsheet document title |
| `tabName` | `string` | Active worksheet tab name |
| `headers` | `string[]` | Ordered list of non-empty column headers from Row 1 |
| `rows` | `SheetRow[]` | Array of row objects keyed by header name |
| `totalRows` | `number` | Total number of records in the dataset (or matched count in `search` mode) |
| `cached` | `boolean` | Whether response was served from Apps Script `CacheService` |
| `updatedAt` | `string` | ISO-8601 timestamp when the sheet was last read into cache |

### `SheetRow`
| Field | Type | Description |
|-------|------|-------------|
| `_row` | `number` | Original 1-based row number in Google Sheet (useful for reference) |
| `[headerName]` | `string` | Formatted display value (`getDisplayValues()`) for that column |

## Normalization & Indexing Rules

- Search compares `normalizeVietnamese(value)` against `normalizeVietnamese(query)`.
- `normalizeVietnamese` converts text to lowercase, decomposes Unicode (`NFD`), strips combining diacritics (`\u0300-\u036f`), and maps `đ`/`Đ` → `d`.
- Multi-word queries are tokenized by whitespace; a row matches when **all** tokens match (AND semantics across row fields or within the selected column).
