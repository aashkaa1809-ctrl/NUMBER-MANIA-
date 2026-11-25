using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

namespace NumberMania
{
    public class AdminSession
    {
        public string Token { get; set; }
        public string Username { get; set; }
        public string DisplayName { get; set; }
        public string Role { get; set; }
        public DateTime ExpiresAt { get; set; }
    }

    public class Program
    {
        private static Database _db;
        private static string _publicDir;
        private static readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private static readonly ConcurrentDictionary<string, AdminSession> _sessions = new ConcurrentDictionary<string, AdminSession>();

        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".css", "text/css; charset=utf-8" },
            { ".js", "application/javascript; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".svg", "image/svg+xml" },
            { ".png", "image/png" },
            { ".jpg", "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".webp", "image/webp" },
            { ".ico", "image/x-icon" },
            { ".woff2", "font/woff2" },
            { ".csv", "text/csv; charset=utf-8" }
        };

        public static void Main(string[] args)
        {
            int port = 3000;
            string envPort = Environment.GetEnvironmentVariable("PORT");
            int p;
            if (!string.IsNullOrEmpty(envPort) && int.TryParse(envPort, out p)) port = p;
            foreach (var arg in args)
            {
                if (arg.StartsWith("--port=", StringComparison.OrdinalIgnoreCase) && int.TryParse(arg.Substring(7), out p))
                    port = p;
            }

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            // Support running from either root folder or bin/
            if (!Directory.Exists(Path.Combine(baseDir, "public")) && Directory.Exists(Path.Combine(Directory.GetCurrentDirectory(), "public")))
                baseDir = Directory.GetCurrentDirectory();

            _publicDir = Path.GetFullPath(Path.Combine(baseDir, "public"));
            string dbPath = Path.GetFullPath(Path.Combine(baseDir, "data", "db.json"));
            _db = new Database(dbPath);

            var listener = new HttpListener();
            string prefix = "http://localhost:" + port + "/";
            listener.Prefixes.Add(prefix);
            listener.Start();

            Console.WriteLine("NUMBER MANIA server running at " + prefix);
            Console.WriteLine("Public directory: " + _publicDir);
            Console.WriteLine("Database file:    " + dbPath);

            var quitEvent = new ManualResetEvent(false);
            Console.CancelKeyPress += (s, e) =>
            {
                e.Cancel = true;
                quitEvent.Set();
            };

            ThreadPool.QueueUserWorkItem(_ =>
            {
                while (listener.IsListening)
                {
                    try
                    {
                        var ctx = listener.GetContext();
                        ThreadPool.QueueUserWorkItem(__ => HandleRequestSafe(ctx));
                    }
                    catch (HttpListenerException)
                    {
                        break;
                    }
                    catch (Exception ex)
                    {
                        Console.Error.WriteLine("Accept error: " + ex.Message);
                    }
                }
            });

            quitEvent.WaitOne();
            listener.Stop();
        }

        private static void HandleRequestSafe(HttpListenerContext ctx)
        {
            try
            {
                HandleRequest(ctx);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("Request error: " + ex);
                try
                {
                    WriteJson(ctx.Response, 500, new { error = "Internal server error: " + ex.Message });
                }
                catch { }
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            var req = ctx.Request;
            var res = ctx.Response;
            string path = (req.Url.AbsolutePath ?? "/").TrimEnd('/');
            if (string.IsNullOrEmpty(path)) path = "/";
            string method = req.HttpMethod.ToUpperInvariant();

            res.Headers["X-Content-Type-Options"] = "nosniff";
            res.Headers["Cache-Control"] = "no-store";

            if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
            {
                HandleApi(ctx, path, method);
                return;
            }

            ServeStaticOrSpa(ctx, req.Url.AbsolutePath ?? "/");
        }

        private static void HandleApi(HttpListenerContext ctx, string path, string method)
        {
            var req = ctx.Request;
            var res = ctx.Response;

            // --- PUBLIC ENDPOINTS ---
            if (path == "/api/bootstrap" && method == "GET")
            {
                WriteJson(res, 200, new
                {
                    settings = _db.GetPublicSettings(),
                    categories = _db.GetPublicCategories(),
                    collections = _db.GetSpecialCollections()
                });
                return;
            }

            if (path == "/api/track-visit" && method == "POST")
            {
                string vid = GetCookie(req, "nm_vid");
                if (string.IsNullOrEmpty(vid))
                {
                    vid = CryptoHelper.GenerateToken(16);
                    res.Headers.Add("Set-Cookie", "nm_vid=" + vid + "; Path=/; Max-Age=2592000; SameSite=Lax");
                }
                long total = _db.TrackVisitor(vid);
                WriteJson(res, 200, new { tracked = true, totalVisitors = total });
                return;
            }

            if (path == "/api/categories" && method == "GET")
            {
                WriteJson(res, 200, new { categories = _db.GetPublicCategories() });
                return;
            }

            if (path == "/api/collections" && method == "GET")
            {
                WriteJson(res, 200, new { collections = _db.GetSpecialCollections() });
                return;
            }

            if (path == "/api/numbers" && method == "GET")
            {
                var q = req.QueryString;
                string idsParam = q["ids"];
                if (!string.IsNullOrWhiteSpace(idsParam))
                {
                    var ids = idsParam.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim()).ToList();
                    WriteJson(res, 200, new { numbers = _db.GetNumbersByIds(ids) });
                    return;
                }

                decimal? minPrice = ParseNullableDecimal(q["minPrice"]);
                decimal? maxPrice = ParseNullableDecimal(q["maxPrice"]);
                bool includeSold = string.Equals(q["includeSold"], "true", StringComparison.OrdinalIgnoreCase);

                var list = _db.QueryPublicNumbers(
                    q["category"],
                    q["search"],
                    q["status"],
                    q["featured"],
                    q["collection"],
                    q["operator"],
                    minPrice,
                    maxPrice,
                    q["sort"],
                    includeSold
                );
                WriteJson(res, 200, new { numbers = list });
                return;
            }

            if (path.StartsWith("/api/numbers/", StringComparison.OrdinalIgnoreCase) && method == "GET")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/numbers/".Length));
                var num = _db.GetPublicNumberById(id);
                if (num == null)
                {
                    WriteJson(res, 404, new { error = "VIP number not found." });
                    return;
                }
                WriteJson(res, 200, new { number = num });
                return;
            }

            if (path == "/api/enquiries" && method == "POST")
            {
                var body = ReadJsonBody(req);
                string err;
                var enq = _db.CreateEnquiry(
                    GetString(body, "name"),
                    GetString(body, "phone"),
                    GetString(body, "email"),
                    GetString(body, "numberId"),
                    GetString(body, "source"),
                    GetString(body, "message"),
                    out err
                );
                if (enq == null)
                {
                    WriteJson(res, 400, new { error = err });
                    return;
                }
                WriteJson(res, 201, new { enquiry = enq });
                return;
            }

            if (path == "/api/orders" && method == "POST")
            {
                var body = ReadJsonBody(req);
                var numberIds = GetStringList(body, "numberIds");
                string err;
                var order = _db.CreateOrder(
                    GetString(body, "name"),
                    GetString(body, "phone"),
                    GetString(body, "email"),
                    GetString(body, "city"),
                    GetString(body, "notes"),
                    numberIds,
                    out err
                );
                if (order == null)
                {
                    WriteJson(res, 400, new { error = err });
                    return;
                }
                WriteJson(res, 201, new { order = order });
                return;
            }

            // --- AUTH ENDPOINTS ---
            if (path == "/api/auth/login" && method == "POST")
            {
                var body = ReadJsonBody(req);
                string username = GetString(body, "username");
                string password = GetString(body, "password");
                var admin = _db.VerifyAdminCredentials(username, password);
                if (admin == null)
                {
                    WriteJson(res, 401, new { error = "Invalid username or password." });
                    return;
                }
                string token = CryptoHelper.GenerateToken(32);
                var session = new AdminSession
                {
                    Token = token,
                    Username = admin.username,
                    DisplayName = admin.displayName,
                    Role = admin.role,
                    ExpiresAt = DateTime.UtcNow.AddHours(12)
                };
                _sessions[token] = session;
                res.Headers.Add("Set-Cookie", "nm_session=" + token + "; Path=/; HttpOnly; Max-Age=43200; SameSite=Lax");
                WriteJson(res, 200, new
                {
                    authenticated = true,
                    admin = new { admin.username, admin.displayName, admin.role }
                });
                return;
            }

            if (path == "/api/auth/logout" && method == "POST")
            {
                string token = GetCookie(req, "nm_session");
                if (!string.IsNullOrEmpty(token))
                {
                    AdminSession removed;
                    _sessions.TryRemove(token, out removed);
                }
                res.Headers.Add("Set-Cookie", "nm_session=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax");
                WriteJson(res, 200, new { authenticated = false });
                return;
            }

            if (path == "/api/auth/me" && method == "GET")
            {
                var session = GetAuthenticatedSession(req);
                if (session == null)
                {
                    WriteJson(res, 401, new { authenticated = false, error = "Unauthorized" });
                    return;
                }
                WriteJson(res, 200, new
                {
                    authenticated = true,
                    admin = new { username = session.Username, displayName = session.DisplayName, role = session.Role }
                });
                return;
            }

            // --- PROTECTED ADMIN ENDPOINTS ---
            if (path.StartsWith("/api/admin/", StringComparison.OrdinalIgnoreCase))
            {
                var session = GetAuthenticatedSession(req);
                if (session == null)
                {
                    WriteJson(res, 401, new { error = "Admin authentication required." });
                    return;
                }
                HandleAdminApi(ctx, path, method, session);
                return;
            }

            WriteJson(res, 404, new { error = "API endpoint not found." });
        }

        private static void HandleAdminApi(HttpListenerContext ctx, string path, string method, AdminSession session)
        {
            var req = ctx.Request;
            var res = ctx.Response;
            string actor = session.Username;

            if (path == "/api/admin/overview" && method == "GET")
            {
                WriteJson(res, 200, new { overview = _db.GetAdminOverview() });
                return;
            }

            // NUMBERS
            if (path == "/api/admin/numbers" && method == "GET")
            {
                WriteJson(res, 200, new { numbers = _db.GetAdminNumbers() });
                return;
            }

            if (path == "/api/admin/numbers" && method == "POST")
            {
                var body = ReadJsonBody(req);
                decimal price = GetDecimal(body, "price", -1);
                string err;
                var created = _db.CreateNumber(
                    GetString(body, "mobileNumber"),
                    GetString(body, "categoryId"),
                    price,
                    GetString(body, "description"),
                    GetString(body, "status") ?? "Available",
                    GetString(body, "operatorName"),
                    GetBool(body, "isFeatured", false),
                    GetString(body, "collectionTag"),
                    actor,
                    out err
                );
                if (created == null)
                {
                    WriteJson(res, 400, new { error = err });
                    return;
                }
                WriteJson(res, 201, new { number = created });
                return;
            }

            if (path.StartsWith("/api/admin/numbers/", StringComparison.OrdinalIgnoreCase))
            {
                string rest = path.Substring("/api/admin/numbers/".Length);
                if (rest.EndsWith("/restore", StringComparison.OrdinalIgnoreCase) && method == "POST")
                {
                    string id = Uri.UnescapeDataString(rest.Substring(0, rest.Length - "/restore".Length));
                    string err;
                    var restored = _db.RestoreNumber(id, actor, out err);
                    if (restored == null) { WriteJson(res, 400, new { error = err }); return; }
                    WriteJson(res, 200, new { number = restored });
                    return;
                }

                string numId = Uri.UnescapeDataString(rest);
                if (method == "PUT")
                {
                    var body = ReadJsonBody(req);
                    decimal? price = body.ContainsKey("price") ? ParseNullableDecimal(Convert.ToString(body["price"], CultureInfo.InvariantCulture)) : null;
                    bool? isFeatured = body.ContainsKey("isFeatured") ? (bool?)GetBool(body, "isFeatured", false) : null;
                    string err;
                    var updated = _db.UpdateNumber(
                        numId,
                        body.ContainsKey("mobileNumber") ? GetString(body, "mobileNumber") : null,
                        body.ContainsKey("categoryId") ? GetString(body, "categoryId") : null,
                        price,
                        body.ContainsKey("description") ? (GetString(body, "description") ?? "") : null,
                        body.ContainsKey("status") ? GetString(body, "status") : null,
                        body.ContainsKey("operatorName") ? (GetString(body, "operatorName") ?? "") : null,
                        isFeatured,
                        body.ContainsKey("collectionTag") ? (GetString(body, "collectionTag") ?? "") : null,
                        actor,
                        out err
                    );
                    if (updated == null) { WriteJson(res, 400, new { error = err }); return; }
                    WriteJson(res, 200, new { number = updated });
                    return;
                }

                if (method == "DELETE")
                {
                    bool permanent = string.Equals(req.QueryString["permanent"], "true", StringComparison.OrdinalIgnoreCase);
                    string err;
                    if (!_db.RemoveNumber(numId, permanent, actor, out err))
                    {
                        WriteJson(res, 400, new { error = err });
                        return;
                    }
                    WriteJson(res, 200, new { deleted = true, permanent });
                    return;
                }
            }

            // CATEGORIES
            if (path == "/api/admin/categories" && method == "GET")
            {
                WriteJson(res, 200, new { categories = _db.GetAdminCategories() });
                return;
            }

            if (path == "/api/admin/categories" && method == "POST")
            {
                var body = ReadJsonBody(req);
                string err;
                var cat = _db.CreateCategory(GetString(body, "name"), GetString(body, "description"), actor, out err);
                if (cat == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 201, new { category = cat });
                return;
            }

            if (path == "/api/admin/categories/reorder" && method == "POST")
            {
                var body = ReadJsonBody(req);
                var ids = GetStringList(body, "orderedIds");
                string err;
                if (!_db.ReorderCategories(ids, actor, out err))
                {
                    WriteJson(res, 400, new { error = err });
                    return;
                }
                WriteJson(res, 200, new { categories = _db.GetAdminCategories() });
                return;
            }

            if (path.StartsWith("/api/admin/categories/", StringComparison.OrdinalIgnoreCase))
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/admin/categories/".Length));
                if (method == "PUT")
                {
                    var body = ReadJsonBody(req);
                    bool? isActive = body.ContainsKey("isActive") ? (bool?)GetBool(body, "isActive", true) : null;
                    string err;
                    var cat = _db.UpdateCategory(
                        id,
                        body.ContainsKey("name") ? GetString(body, "name") : null,
                        body.ContainsKey("description") ? (GetString(body, "description") ?? "") : null,
                        isActive,
                        actor,
                        out err
                    );
                    if (cat == null) { WriteJson(res, 400, new { error = err }); return; }
                    WriteJson(res, 200, new { category = cat });
                    return;
                }
                if (method == "DELETE")
                {
                    string err;
                    if (!_db.DeleteCategory(id, actor, out err))
                    {
                        WriteJson(res, 400, new { error = err });
                        return;
                    }
                    WriteJson(res, 200, new { deleted = true });
                    return;
                }
            }

            // BULK IMPORT / EXPORT
            if (path == "/api/admin/import" && method == "POST")
            {
                var body = ReadJsonBody(req);
                string fileName = (GetString(body, "fileName") ?? "import.csv").ToLowerInvariant();
                string contentBase64 = GetString(body, "contentBase64");
                string csvText = GetString(body, "csvText");

                List<List<string>> rows;
                try
                {
                    if (!string.IsNullOrEmpty(contentBase64))
                    {
                        byte[] rawBytes = Convert.FromBase64String(contentBase64);
                        if (fileName.EndsWith(".xlsx"))
                        {
                            rows = ImportExport.ParseXlsx(rawBytes);
                        }
                        else
                        {
                            rows = ImportExport.ParseCsv(Encoding.UTF8.GetString(rawBytes));
                        }
                    }
                    else
                    {
                        rows = ImportExport.ParseCsv(csvText ?? "");
                    }
                }
                catch (Exception ex)
                {
                    WriteJson(res, 400, new { error = "Failed to parse import file: " + ex.Message });
                    return;
                }

                var result = _db.BulkImportRows(rows, actor);
                WriteJson(res, 200, new { result });
                return;
            }

            if (path == "/api/admin/export" && method == "GET")
            {
                bool includeArchived = string.Equals(req.QueryString["includeArchived"], "true", StringComparison.OrdinalIgnoreCase);
                string csv = _db.ExportInventoryCsv(includeArchived);
                byte[] bytes = Encoding.UTF8.GetBytes(csv);
                res.StatusCode = 200;
                res.ContentType = "text/csv; charset=utf-8";
                res.Headers["Content-Disposition"] = "attachment; filename=\"number-mania-inventory.csv\"";
                res.ContentLength64 = bytes.Length;
                res.OutputStream.Write(bytes, 0, bytes.Length);
                res.OutputStream.Close();
                return;
            }

            if (path == "/api/admin/export-template" && method == "GET")
            {
                string csv = ImportExport.BuildCsvTemplate();
                byte[] bytes = Encoding.UTF8.GetBytes(csv);
                res.StatusCode = 200;
                res.ContentType = "text/csv; charset=utf-8";
                res.Headers["Content-Disposition"] = "attachment; filename=\"number-mania-import-template.csv\"";
                res.ContentLength64 = bytes.Length;
                res.OutputStream.Write(bytes, 0, bytes.Length);
                res.OutputStream.Close();
                return;
            }

            // ENQUIRIES
            if (path == "/api/admin/enquiries" && method == "GET")
            {
                WriteJson(res, 200, new { enquiries = _db.GetAdminEnquiries() });
                return;
            }

            if (path.StartsWith("/api/admin/enquiries/", StringComparison.OrdinalIgnoreCase) && method == "PUT")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/admin/enquiries/".Length));
                var body = ReadJsonBody(req);
                string err;
                var enq = _db.UpdateEnquiry(id, GetString(body, "status"), body.ContainsKey("adminNotes") ? (GetString(body, "adminNotes") ?? "") : null, actor, out err);
                if (enq == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 200, new { enquiry = enq });
                return;
            }

            // ORDERS
            if (path == "/api/admin/orders" && method == "GET")
            {
                WriteJson(res, 200, new { orders = _db.GetAdminOrders() });
                return;
            }

            if (path.StartsWith("/api/admin/orders/", StringComparison.OrdinalIgnoreCase) && method == "PUT")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/admin/orders/".Length));
                var body = ReadJsonBody(req);
                string err;
                var ord = _db.UpdateOrder(id, GetString(body, "status"), actor, out err);
                if (ord == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 200, new { order = ord });
                return;
            }

            // CUSTOMERS
            if (path == "/api/admin/customers" && method == "GET")
            {
                WriteJson(res, 200, new { customers = _db.GetAdminCustomers() });
                return;
            }

            if (path == "/api/admin/customers" && method == "POST")
            {
                var body = ReadJsonBody(req);
                string err;
                var cust = _db.SaveCustomer(null, GetString(body, "name"), GetString(body, "phone"), GetString(body, "email"), GetString(body, "city"), GetString(body, "notes"), actor, out err);
                if (cust == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 201, new { customer = cust });
                return;
            }

            if (path.StartsWith("/api/admin/customers/", StringComparison.OrdinalIgnoreCase) && method == "PUT")
            {
                string id = Uri.UnescapeDataString(path.Substring("/api/admin/customers/".Length));
                var body = ReadJsonBody(req);
                string err;
                var cust = _db.SaveCustomer(id, GetString(body, "name"), GetString(body, "phone"), GetString(body, "email"), GetString(body, "city"), GetString(body, "notes"), actor, out err);
                if (cust == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 200, new { customer = cust });
                return;
            }

            // SETTINGS
            if (path == "/api/admin/settings" && method == "GET")
            {
                WriteJson(res, 200, new { settings = _db.GetPublicSettings() });
                return;
            }

            if (path == "/api/admin/settings" && method == "PUT")
            {
                var body = ReadJsonBody(req);
                var settingsObj = new StoreSettings
                {
                    businessName = GetString(body, "businessName"),
                    tagline = GetString(body, "tagline"),
                    whatsappNumber = GetString(body, "whatsappNumber"),
                    phoneNumber = GetString(body, "phoneNumber"),
                    email = GetString(body, "email"),
                    address = GetString(body, "address"),
                    currencySymbol = GetString(body, "currencySymbol"),
                    supportHours = GetString(body, "supportHours")
                };
                string err;
                var saved = _db.UpdateSettings(
                    settingsObj,
                    GetString(body, "newPassword"),
                    GetString(body, "currentPassword"),
                    session.Username,
                    actor,
                    out err
                );
                if (saved == null) { WriteJson(res, 400, new { error = err }); return; }
                WriteJson(res, 200, new { settings = saved });
                return;
            }

            WriteJson(res, 404, new { error = "Admin endpoint not found." });
        }

        private static void ServeStaticOrSpa(HttpListenerContext ctx, string rawPath)
        {
            string relPath = rawPath.Split('?')[0].TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            string targetPath = string.IsNullOrEmpty(relPath)
                ? Path.Combine(_publicDir, "index.html")
                : Path.GetFullPath(Path.Combine(_publicDir, relPath));

            // Prevent traversal
            if (!targetPath.StartsWith(_publicDir, StringComparison.OrdinalIgnoreCase))
            {
                ctx.Response.StatusCode = 403;
                ctx.Response.Close();
                return;
            }

            // If file doesn't exist or is directory, serve SPA index.html (for clean URLs like /series/0000-series, /number/NM-1001, /admin)
            if (!File.Exists(targetPath))
            {
                // If it specifically requested a missing static asset (.js, .css, .png, .svg), return 404
                string reqExt = Path.GetExtension(targetPath);
                if (!string.IsNullOrEmpty(reqExt) && !string.Equals(reqExt, ".html", StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.StatusCode = 404;
                    ctx.Response.Close();
                    return;
                }
                targetPath = Path.Combine(_publicDir, "index.html");
            }

            if (!File.Exists(targetPath))
            {
                ctx.Response.StatusCode = 404;
                ctx.Response.Close();
                return;
            }

            string ext = Path.GetExtension(targetPath);
            string mime;
            if (!MimeTypes.TryGetValue(ext, out mime)) mime = "application/octet-stream";

            byte[] data = File.ReadAllBytes(targetPath);
            ctx.Response.StatusCode = 200;
            ctx.Response.ContentType = mime;
            ctx.Response.ContentLength64 = data.Length;
            ctx.Response.OutputStream.Write(data, 0, data.Length);
            ctx.Response.OutputStream.Close();
        }

        private static AdminSession GetAuthenticatedSession(HttpListenerRequest req)
        {
            string token = GetCookie(req, "nm_session");
            if (string.IsNullOrEmpty(token)) return null;
            AdminSession s;
            if (!_sessions.TryGetValue(token, out s)) return null;
            if (s.ExpiresAt < DateTime.UtcNow)
            {
                AdminSession removed;
                _sessions.TryRemove(token, out removed);
                return null;
            }
            return s;
        }

        private static string GetCookie(HttpListenerRequest req, string name)
        {
            var cookie = req.Cookies[name];
            if (cookie != null && !string.IsNullOrEmpty(cookie.Value))
                return cookie.Value;

            string rawHeader = req.Headers["Cookie"];
            if (string.IsNullOrEmpty(rawHeader)) return null;
            foreach (var part in rawHeader.Split(';'))
            {
                int eq = part.IndexOf('=');
                if (eq > 0)
                {
                    string k = part.Substring(0, eq).Trim();
                    if (string.Equals(k, name, StringComparison.OrdinalIgnoreCase))
                        return part.Substring(eq + 1).Trim();
                }
            }
            return null;
        }

        private static Dictionary<string, object> ReadJsonBody(HttpListenerRequest req)
        {
            using (var reader = new StreamReader(req.InputStream, req.ContentEncoding ?? Encoding.UTF8))
            {
                string raw = reader.ReadToEnd();
                if (string.IsNullOrWhiteSpace(raw)) return new Dictionary<string, object>();
                var parsed = _json.Deserialize<Dictionary<string, object>>(raw);
                return parsed ?? new Dictionary<string, object>();
            }
        }

        private static void WriteJson(HttpListenerResponse res, int statusCode, object payload)
        {
            string json = _json.Serialize(payload);
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            res.StatusCode = statusCode;
            res.ContentType = "application/json; charset=utf-8";
            res.ContentLength64 = bytes.Length;
            res.OutputStream.Write(bytes, 0, bytes.Length);
            res.OutputStream.Close();
        }

        private static string GetString(Dictionary<string, object> dict, string key)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null)
                return Convert.ToString(val, CultureInfo.InvariantCulture);
            return null;
        }

        private static decimal GetDecimal(Dictionary<string, object> dict, string key, decimal fallback)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null)
            {
                decimal d;
                if (decimal.TryParse(Convert.ToString(val, CultureInfo.InvariantCulture), NumberStyles.Any, CultureInfo.InvariantCulture, out d))
                    return d;
            }
            return fallback;
        }

        private static decimal? ParseNullableDecimal(string s)
        {
            if (string.IsNullOrWhiteSpace(s)) return null;
            decimal d;
            return decimal.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out d) ? (decimal?)d : null;
        }

        private static bool GetBool(Dictionary<string, object> dict, string key, bool fallback)
        {
            object val;
            if (dict != null && dict.TryGetValue(key, out val) && val != null)
            {
                if (val is bool) return (bool)val;
                bool b;
                if (bool.TryParse(Convert.ToString(val, CultureInfo.InvariantCulture), out b)) return b;
            }
            return fallback;
        }

        private static List<string> GetStringList(Dictionary<string, object> dict, string key)
        {
            var list = new List<string>();
            object val;
            if (dict == null || !dict.TryGetValue(key, out val) || val == null) return list;
            var arr = val as System.Collections.IEnumerable;
            if (arr != null && !(val is string))
            {
                foreach (var item in arr)
                {
                    if (item != null) list.Add(Convert.ToString(item, CultureInfo.InvariantCulture));
                }
            }
            return list;
        }
    }
}
