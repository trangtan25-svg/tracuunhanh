# Data Model: SheetSearch Portal (Aircraft Configuration — DATA TASK SEARCH / DATA CONF)

## Normalized Sheet Schema

When the spreadsheet uses Row 1 as numeric column indices (`1..17`) and Row 2 as column names (`A/C`, `TYPE AC`, ...), `normalizeDataset()` promotes Row 2 to `headers` and begins data records at Row 3 (`_row >= 3`).

### Observed Fields (`17` columns)
| Group | Column Header | Example Value |
|-------|---------------|---------------|
| Định danh | `A/C` | `B218`, `A323`, `A897` |
| Định danh | `TYPE AC` | `ATR72`, `A321`, `A350`, `B787` |
| Định danh | `TYPE A/C` | `ATR72`, `A321-R`, `A350-B` |
| Định danh | `MSN` | `877`, `4669`, `197` |
| Thiết bị & An toàn | `IFE` | `N/A`, `Panasonic/DMPES`, `THALES AVANT` |
| Thiết bị & An toàn | `FAK` | `S6-01-0005-(306,312,320) S6-01-0005-ATR` |
| Thiết bị & An toàn | `MEDICAL KIT` | `6240-28`, `6240-22` |
| Thiết bị & An toàn | `EEL` | `ATR72-EEL-006`, `VNA-A350EEL-002` |
| Nội thất & Ghế | `SEAT COVER` | `SAE-AT7B-VAE`, `SAE-350B-VAE` |
| Nội thất & Ghế | `C-LASS` | `25-25-85`, `25-20-09 / 25-20-10 / 25-20-11` |
| Nội thất & Ghế | `YD-CLASS` | `N/A`, `25-20-17` |
| Nội thất & Ghế | `Y-CLASS` | `25-28-48`, `25-29-57`, `25-20-17` |
| Nội thất & Ghế | `SỐ GHẾ` | `68W`, `8C/201W`, `29J/36W/240Y` |
| Khoang & Khác | `OFCR` | `Y` |
| Khoang & Khác | `OFAR` | `Y` |
| Khoang & Khác | `CONF RÈM` | *(optional)* |
| Khoang & Khác | `CONF THẢM` | *(optional)* |

## Dynamic Fallback
If the user connects another tab (`DATA  TASK SEARCH`) with different column headers, all grouping, chips, and quick-answer cards automatically fall back cleanly to the sheet's actual headers without hardcoding failures.
