using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Xml;

namespace NumberMania
{
    public static class ImportExport
    {
        public static List<List<string>> ParseCsv(string content)
        {
            var rows = new List<List<string>>();
            if (string.IsNullOrEmpty(content)) return rows;

            // Strip UTF-8 BOM if present
            if (content.Length > 0 && content[0] == '\uFEFF')
                content = content.Substring(1);

            var currentRow = new List<string>();
            var field = new StringBuilder();
            bool inQuotes = false;

            for (int i = 0; i < content.Length; i++)
            {
                char c = content[i];
                if (inQuotes)
                {
                    if (c == '"')
                    {
                        if (i + 1 < content.Length && content[i + 1] == '"')
                        {
                            field.Append('"');
                            i++;
                        }
                        else
                        {
                            inQuotes = false;
                        }
                    }
                    else
                    {
                        field.Append(c);
                    }
                }
                else
                {
                    if (c == '"')
                    {
                        inQuotes = true;
                    }
                    else if (c == ',')
                    {
                        currentRow.Add(field.ToString().Trim());
                        field.Clear();
                    }
                    else if (c == '\r' || c == '\n')
                    {
                        if (c == '\r' && i + 1 < content.Length && content[i + 1] == '\n')
                            i++;
                        currentRow.Add(field.ToString().Trim());
                        field.Clear();
                        if (!IsRowEmpty(currentRow))
                            rows.Add(currentRow);
                        currentRow = new List<string>();
                    }
                    else
                    {
                        field.Append(c);
                    }
                }
            }

            if (field.Length > 0 || currentRow.Count > 0)
            {
                currentRow.Add(field.ToString().Trim());
                if (!IsRowEmpty(currentRow))
                    rows.Add(currentRow);
            }

            return rows;
        }

        public static List<List<string>> ParseXlsx(byte[] xlsxBytes)
        {
            var rows = new List<List<string>>();
            using (var ms = new MemoryStream(xlsxBytes))
            using (var archive = new ZipArchive(ms, ZipArchiveMode.Read))
            {
                var sharedStrings = new List<string>();
                var sstEntry = archive.GetEntry("xl/sharedStrings.xml");
                if (sstEntry != null)
                {
                    using (var s = sstEntry.Open())
                    {
                        var doc = new XmlDocument();
                        doc.Load(s);
                        var siNodes = doc.GetElementsByTagName("si");
                        foreach (XmlNode si in siNodes)
                        {
                            var sb = new StringBuilder();
                            var tNodes = ((XmlElement)si).GetElementsByTagName("t");
                            foreach (XmlNode t in tNodes)
                                sb.Append(t.InnerText);
                            sharedStrings.Add(sb.ToString());
                        }
                    }
                }

                // Pick first worksheet
                ZipArchiveEntry sheetEntry = archive.GetEntry("xl/worksheets/sheet1.xml");
                if (sheetEntry == null)
                {
                    foreach (var e in archive.Entries)
                    {
                        if (e.FullName.StartsWith("xl/worksheets/sheet", StringComparison.OrdinalIgnoreCase) &&
                            e.FullName.EndsWith(".xml", StringComparison.OrdinalIgnoreCase))
                        {
                            sheetEntry = e;
                            break;
                        }
                    }
                }
                if (sheetEntry == null)
                    throw new InvalidOperationException("No worksheet found inside XLSX workbook.");

                using (var s = sheetEntry.Open())
                {
                    var doc = new XmlDocument();
                    doc.Load(s);
                    var rowNodes = doc.GetElementsByTagName("row");
                    foreach (XmlNode rowNode in rowNodes)
                    {
                        var rowValues = new Dictionary<int, string>();
                        int maxCol = -1;
                        foreach (XmlNode cellNode in rowNode.ChildNodes)
                        {
                            if (!string.Equals(cellNode.LocalName, "c", StringComparison.OrdinalIgnoreCase))
                                continue;
                            string cellRef = cellNode.Attributes != null && cellNode.Attributes["r"] != null
                                ? cellNode.Attributes["r"].Value
                                : "";
                            int colIdx = ParseColumnIndex(cellRef);
                            if (colIdx < 0) colIdx = maxCol + 1;
                            if (colIdx > maxCol) maxCol = colIdx;

                            string cellType = cellNode.Attributes != null && cellNode.Attributes["t"] != null
                                ? cellNode.Attributes["t"].Value
                                : "";

                            string val = "";
                            foreach (XmlNode child in cellNode.ChildNodes)
                            {
                                if (string.Equals(child.LocalName, "v", StringComparison.OrdinalIgnoreCase))
                                {
                                    val = child.InnerText ?? "";
                                    if (cellType == "s")
                                    {
                                        int idx;
                                        if (int.TryParse(val, out idx) && idx >= 0 && idx < sharedStrings.Count)
                                            val = sharedStrings[idx];
                                    }
                                    break;
                                }
                                else if (string.Equals(child.LocalName, "is", StringComparison.OrdinalIgnoreCase))
                                {
                                    val = child.InnerText ?? "";
                                    break;
                                }
                            }
                            rowValues[colIdx] = val.Trim();
                        }

                        if (maxCol >= 0)
                        {
                            var rowList = new List<string>();
                            for (int c = 0; c <= maxCol; c++)
                            {
                                string v;
                                rowList.Add(rowValues.TryGetValue(c, out v) ? v : "");
                            }
                            if (!IsRowEmpty(rowList))
                                rows.Add(rowList);
                        }
                    }
                }
            }
            return rows;
        }

        private static int ParseColumnIndex(string cellRef)
        {
            if (string.IsNullOrEmpty(cellRef)) return -1;
            int col = 0;
            bool found = false;
            foreach (char ch in cellRef)
            {
                if (ch >= 'A' && ch <= 'Z')
                {
                    found = true;
                    col = col * 26 + (ch - 'A' + 1);
                }
                else if (ch >= 'a' && ch <= 'z')
                {
                    found = true;
                    col = col * 26 + (ch - 'a' + 1);
                }
                else
                {
                    break;
                }
            }
            return found ? col - 1 : -1;
        }

        private static bool IsRowEmpty(List<string> row)
        {
            foreach (var cell in row)
            {
                if (!string.IsNullOrWhiteSpace(cell)) return false;
            }
            return true;
        }

        public static string BuildCsvExport(IEnumerable<VipNumber> numbers, Dictionary<string, string> categoryNamesById)
        {
            var sb = new StringBuilder();
            sb.Append('\uFEFF'); // UTF-8 BOM for clean Excel opening
            sb.AppendLine("ID,Mobile Number,Formatted Number,Category,Price,Status,Operator,Featured,Collection,Description,Date Added");

            foreach (var n in numbers)
            {
                string catName;
                if (string.IsNullOrEmpty(n.categoryId) || !categoryNamesById.TryGetValue(n.categoryId, out catName))
                    catName = "Uncategorized";

                sb.Append(CsvEscape(n.id)).Append(',');
                sb.Append(CsvEscape(n.rawNumber)).Append(',');
                sb.Append(CsvEscape(n.formattedNumber)).Append(',');
                sb.Append(CsvEscape(catName)).Append(',');
                sb.Append(n.price.ToString("0.##", CultureInfo.InvariantCulture)).Append(',');
                sb.Append(CsvEscape(n.status)).Append(',');
                sb.Append(CsvEscape(n.operatorName ?? "")).Append(',');
                sb.Append(n.isFeatured ? "Yes" : "No").Append(',');
                sb.Append(CsvEscape(n.collectionTag ?? "")).Append(',');
                sb.Append(CsvEscape(n.description ?? "")).Append(',');
                sb.Append(CsvEscape(n.dateAdded ?? ""));
                sb.AppendLine();
            }

            return sb.ToString();
        }

        public static string BuildCsvTemplate()
        {
            var sb = new StringBuilder();
            sb.Append('\uFEFF');
            sb.AppendLine("mobile_number,category,price,status,operator,featured,collection,description");
            sb.AppendLine("9876500001,0000 Series,45000,Available,Airtel,Yes,Royal 0000 Suite,Signature 0000 ending VIP mobile number");
            sb.AppendLine("9955551155,55 Series,28000,Available,Jio,No,,Balanced double-55 executive number");
            return sb.ToString();
        }

        private static string CsvEscape(string value)
        {
            if (value == null) return "";
            if (value.Contains(",") || value.Contains("\"") || value.Contains("\n") || value.Contains("\r"))
                return "\"" + value.Replace("\"", "\"\"") + "\"";
            return value;
        }
    }
}
