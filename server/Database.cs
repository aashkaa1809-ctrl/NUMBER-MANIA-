using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;

namespace NumberMania
{
    public class Database
    {
        private readonly string _dbPath;
        private readonly object _lock = new object();
        private readonly JavaScriptSerializer _json;
        private DatabaseState _state;

        public Database(string dbPath)
        {
            _dbPath = dbPath;
            _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            LoadOrSeed();
        }

        private void LoadOrSeed()
        {
            lock (_lock)
            {
                string dir = Path.GetDirectoryName(_dbPath);
                if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                    Directory.CreateDirectory(dir);

                if (File.Exists(_dbPath))
                {
                    string raw = File.ReadAllText(_dbPath, Encoding.UTF8);
                    _state = _json.Deserialize<DatabaseState>(raw);
                    if (_state != null)
                    {
                        EnsureCollectionsInitialized();
                        return;
                    }
                }

                _state = CreateSeedState();
                SaveLocked();
            }
        }

        private void EnsureCollectionsInitialized()
        {
            if (_state.visitorSessions == null) _state.visitorSessions = new List<string>();
            if (_state.admins == null) _state.admins = new List<AdminUser>();
            if (_state.categories == null) _state.categories = new List<Category>();
            if (_state.numbers == null) _state.numbers = new List<VipNumber>();
            if (_state.enquiries == null) _state.enquiries = new List<Enquiry>();
            if (_state.orders == null) _state.orders = new List<Order>();
            if (_state.customers == null) _state.customers = new List<Customer>();
            if (_state.activities == null) _state.activities = new List<ActivityLog>();
            if (_state.settings == null) _state.settings = DefaultSettings();
        }

        private StoreSettings DefaultSettings()
        {
            return new StoreSettings
            {
                businessName = "NUMBER MANIA",
                tagline = "Curated VIP & Signature Mobile Numbers",
                whatsappNumber = "917404100100",
                phoneNumber = "+91 74041 00100",
                email = "concierge@numbermania.in",
                address = "Suite 402, Prestige Crown Tower, Mumbai, India",
                currencySymbol = "₹",
                supportHours = "Mon – Sat, 10:00 AM – 8:00 PM IST"
            };
        }

        private DatabaseState CreateSeedState()
        {
            string now = DateTime.UtcNow.ToString("o");
            string salt = CryptoHelper.GenerateSalt();
            string hash = CryptoHelper.HashPassword("NumberMania@2026", salt);

            var categories = new List<Category>
            {
                new Category { id = "CAT-001", name = "0000 Series", slug = "0000-series", description = "Prestigious quadruple-zero endings and commanding 0000 sequences.", sortOrder = 1, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-002", name = "55 Series", slug = "55-series", description = "Balanced double-55 signatures prized for business recall and symmetry.", sortOrder = 2, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-003", name = "Penta Numbers", slug = "penta-numbers", description = "Rare five-identical-digit sequences for unmistakable distinction.", sortOrder = 3, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-004", name = "Repeating Numbers", slug = "repeating-numbers", description = "Rhythmic repeating pairs and twin-pattern numbers built for instant memory.", sortOrder = 4, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-005", name = "VIP Numbers", slug = "vip-numbers", description = "Executive flagship mobile numbers reserved for leaders and collectors.", sortOrder = 5, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-006", name = "Fancy Numbers", slug = "fancy-numbers", description = "Mirror patterns, ascending runs, and distinctive boutique combinations.", sortOrder = 6, isActive = true, isSystemAll = false, createdAt = now },
                new Category { id = "CAT-007", name = "All Numbers", slug = "all-numbers", description = "Complete live vault across every Number Mania series.", sortOrder = 7, isActive = true, isSystemAll = true, createdAt = now }
            };

            var numbers = new List<VipNumber>();
            int seq = 1001;

            var activities = new List<ActivityLog>
            {
                new ActivityLog
                {
                    id = "ACT-" + CryptoHelper.GenerateToken(4).ToUpperInvariant(),
                    type = "system",
                    title = "Vault Initialized",
                    detail = "NUMBER MANIA initialized with 7 series and empty inventory ready for owner listings.",
                    actor = "System",
                    timestamp = now
                }
            };

            return new DatabaseState
            {
                nextNumberSeq = seq,
                nextCategorySeq = 8,
                nextEnquirySeq = 101,
                nextOrderSeq = 5001,
                nextCustomerSeq = 201,
                totalVisitors = 0,
                visitorSessions = new List<string>(),
                settings = DefaultSettings(),
                admins = new List<AdminUser>
                {
                    new AdminUser
                    {
                        id = "ADM-1",
                        username = "admin",
                        displayName = "Owner & Vault Administrator",
                        passwordSalt = salt,
                        passwordHash = hash,
                        role = "Owner"
                    }
                },
                categories = categories,
                numbers = numbers,
                enquiries = new List<Enquiry>(),
                orders = new List<Order>(),
                customers = new List<Customer>(),
                activities = activities
            };
        }

        private void SaveLocked()
        {
            string json = _json.Serialize(_state);
            string tmpPath = _dbPath + ".tmp";
            File.WriteAllText(tmpPath, json, Encoding.UTF8);
            if (File.Exists(_dbPath))
                File.Delete(_dbPath);
            File.Move(tmpPath, _dbPath);
        }

        private void LogActivityLocked(string type, string title, string detail, string actor)
        {
            _state.activities.Insert(0, new ActivityLog
            {
                id = "ACT-" + DateTime.UtcNow.Ticks.ToString("x").ToUpperInvariant(),
                type = type,
                title = title,
                detail = detail,
                actor = actor ?? "Admin",
                timestamp = DateTime.UtcNow.ToString("o")
            });
            if (_state.activities.Count > 100)
                _state.activities.RemoveRange(100, _state.activities.Count - 100);
        }

        public StoreSettings GetPublicSettings()
        {
            lock (_lock)
            {
                return CloneSettings(_state.settings);
            }
        }

        private StoreSettings CloneSettings(StoreSettings s)
        {
            return new StoreSettings
            {
                businessName = s.businessName,
                tagline = s.tagline,
                whatsappNumber = s.whatsappNumber,
                phoneNumber = s.phoneNumber,
                email = s.email,
                address = s.address,
                currencySymbol = s.currencySymbol,
                supportHours = s.supportHours
            };
        }

        public long TrackVisitor(string visitorToken)
        {
            lock (_lock)
            {
                if (!string.IsNullOrEmpty(visitorToken) && !_state.visitorSessions.Contains(visitorToken))
                {
                    _state.visitorSessions.Add(visitorToken);
                    if (_state.visitorSessions.Count > 5000)
                        _state.visitorSessions.RemoveAt(0);
                    _state.totalVisitors++;
                    SaveLocked();
                }
                return _state.totalVisitors;
            }
        }

        public List<object> GetPublicCategories()
        {
            lock (_lock)
            {
                var activeCats = _state.categories
                    .Where(c => c.isActive)
                    .OrderBy(c => c.sortOrder)
                    .ToList();

                var publicNums = _state.numbers.Where(n => !n.isDeleted).ToList();
                var result = new List<object>();

                foreach (var c in activeCats)
                {
                    int availableCount;
                    int totalCount;
                    if (c.isSystemAll)
                    {
                        availableCount = publicNums.Count(n => n.status == "Available");
                        totalCount = publicNums.Count;
                    }
                    else
                    {
                        availableCount = publicNums.Count(n => n.categoryId == c.id && n.status == "Available");
                        totalCount = publicNums.Count(n => n.categoryId == c.id);
                    }

                    result.Add(new
                    {
                        c.id,
                        c.name,
                        c.slug,
                        c.description,
                        c.sortOrder,
                        c.isActive,
                        c.isSystemAll,
                        availableCount,
                        totalCount
                    });
                }
                return result;
            }
        }

        public List<object> QueryPublicNumbers(string categorySlug, string search, string status, string featured, string collection, string operatorName, decimal? minPrice, decimal? maxPrice, string sort, bool includeSold)
        {
            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                Category selectedCat = null;
                if (!string.IsNullOrWhiteSpace(categorySlug))
                {
                    selectedCat = _state.categories.FirstOrDefault(c =>
                        c.isActive && string.Equals(c.slug, categorySlug, StringComparison.OrdinalIgnoreCase));
                    if (selectedCat == null)
                        return new List<object>();
                }

                IEnumerable<VipNumber> query = _state.numbers.Where(n => !n.isDeleted);

                // Filter out numbers in deactivated categories unless viewing All Numbers
                query = query.Where(n =>
                {
                    Category cat;
                    return catById.TryGetValue(n.categoryId ?? "", out cat) && cat.isActive;
                });

                if (selectedCat != null && !selectedCat.isSystemAll)
                    query = query.Where(n => n.categoryId == selectedCat.id);

                if (!string.IsNullOrWhiteSpace(status))
                {
                    query = query.Where(n => string.Equals(n.status, status, StringComparison.OrdinalIgnoreCase));
                }
                else if (!includeSold)
                {
                    // Automatic removal of Sold & Unavailable numbers from available listings
                    query = query.Where(n => n.status == "Available");
                }

                if (string.Equals(featured, "true", StringComparison.OrdinalIgnoreCase))
                    query = query.Where(n => n.isFeatured);

                if (!string.IsNullOrWhiteSpace(collection))
                    query = query.Where(n => string.Equals(n.collectionTag ?? "", collection, StringComparison.OrdinalIgnoreCase));

                if (!string.IsNullOrWhiteSpace(operatorName))
                    query = query.Where(n => string.Equals(n.operatorName ?? "", operatorName, StringComparison.OrdinalIgnoreCase));

                if (minPrice.HasValue)
                    query = query.Where(n => n.price >= minPrice.Value);

                if (maxPrice.HasValue)
                    query = query.Where(n => n.price <= maxPrice.Value);

                if (!string.IsNullOrWhiteSpace(search))
                {
                    string term = search.Trim().ToLowerInvariant();
                    string digitsOnly = CryptoHelper.ExtractDigits(term);
                    query = query.Where(n =>
                    {
                        Category cat;
                        string catName = catById.TryGetValue(n.categoryId ?? "", out cat) ? cat.name : "";
                        bool matchText =
                            (n.formattedNumber ?? "").ToLowerInvariant().Contains(term) ||
                            (n.rawNumber ?? "").ToLowerInvariant().Contains(term) ||
                            (n.description ?? "").ToLowerInvariant().Contains(term) ||
                            (n.operatorName ?? "").ToLowerInvariant().Contains(term) ||
                            (n.collectionTag ?? "").ToLowerInvariant().Contains(term) ||
                            catName.ToLowerInvariant().Contains(term) ||
                            (n.id ?? "").ToLowerInvariant().Contains(term);
                        bool matchDigits = !string.IsNullOrEmpty(digitsOnly) && (n.rawNumber ?? "").Contains(digitsOnly);
                        return matchText || matchDigits;
                    });
                }

                switch ((sort ?? "").ToLowerInvariant())
                {
                    case "price_asc":
                        query = query.OrderBy(n => n.price).ThenByDescending(n => n.dateAdded);
                        break;
                    case "price_desc":
                        query = query.OrderByDescending(n => n.price).ThenByDescending(n => n.dateAdded);
                        break;
                    case "recent":
                        query = query.OrderByDescending(n => n.dateAdded);
                        break;
                    case "number_asc":
                        query = query.OrderBy(n => n.rawNumber);
                        break;
                    default: // featured
                        query = query.OrderByDescending(n => n.isFeatured).ThenByDescending(n => n.dateAdded);
                        break;
                }

                return query.Select(n => ProjectNumber(n, catById)).ToList();
            }
        }

        public object GetPublicNumberById(string id)
        {
            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                var num = _state.numbers.FirstOrDefault(n =>
                    !n.isDeleted && (string.Equals(n.id, id, StringComparison.OrdinalIgnoreCase) || n.rawNumber == id));
                if (num == null) return null;
                return ProjectNumber(num, catById);
            }
        }

        public List<object> GetNumbersByIds(List<string> ids)
        {
            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                var idSet = new HashSet<string>(ids ?? new List<string>(), StringComparer.OrdinalIgnoreCase);
                return _state.numbers
                    .Where(n => !n.isDeleted && idSet.Contains(n.id))
                    .Select(n => ProjectNumber(n, catById))
                    .ToList();
            }
        }

        public List<object> GetSpecialCollections()
        {
            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                var available = _state.numbers
                    .Where(n => !n.isDeleted && n.status == "Available" && !string.IsNullOrWhiteSpace(n.collectionTag))
                    .ToList();

                return available
                    .GroupBy(n => n.collectionTag)
                    .Select(g => new
                    {
                        name = g.Key,
                        slug = CryptoHelper.Slugify(g.Key),
                        count = g.Count(),
                        minPrice = g.Min(x => x.price),
                        previewNumbers = g.OrderByDescending(x => x.isFeatured).Take(3).Select(x => ProjectNumber(x, catById)).ToList()
                    })
                    .OrderByDescending(c => c.count)
                    .ToList<object>();
            }
        }

        private object ProjectNumber(VipNumber n, Dictionary<string, Category> catById)
        {
            Category cat;
            catById.TryGetValue(n.categoryId ?? "", out cat);
            return new
            {
                n.id,
                n.rawNumber,
                n.formattedNumber,
                n.categoryId,
                categoryName = cat != null ? cat.name : "Uncategorized",
                categorySlug = cat != null ? cat.slug : "all-numbers",
                n.price,
                n.description,
                n.status,
                n.operatorName,
                n.dateAdded,
                n.isFeatured,
                n.collectionTag,
                n.isDeleted,
                n.soldAt,
                n.updatedAt
            };
        }

        public Enquiry CreateEnquiry(string name, string phone, string email, string numberId, string source, string message, out string error)
        {
            error = null;
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(phone))
            {
                error = "Please provide your name and contact phone number.";
                return null;
            }

            lock (_lock)
            {
                VipNumber num = null;
                if (!string.IsNullOrWhiteSpace(numberId))
                {
                    num = _state.numbers.FirstOrDefault(n => !n.isDeleted && string.Equals(n.id, numberId, StringComparison.OrdinalIgnoreCase));
                    if (num == null)
                    {
                        error = "Selected VIP number was not found.";
                        return null;
                    }
                    if (num.status == "Sold" || num.status == "Unavailable")
                    {
                        error = "Purchase enquiries are disabled because this number is " + num.status.ToUpperInvariant() + ".";
                        return null;
                    }
                }

                string now = DateTime.UtcNow.ToString("o");
                var customer = UpsertCustomerLocked(name.Trim(), phone.Trim(), (email ?? "").Trim(), "", false, true, 0, now);

                var enquiry = new Enquiry
                {
                    id = "ENQ-" + (_state.nextEnquirySeq++),
                    customerId = customer.id,
                    customerName = name.Trim(),
                    phone = phone.Trim(),
                    email = (email ?? "").Trim(),
                    numberId = num != null ? num.id : null,
                    rawNumber = num != null ? num.rawNumber : null,
                    formattedNumber = num != null ? num.formattedNumber : null,
                    source = string.IsNullOrWhiteSpace(source) ? "Website" : source.Trim(),
                    message = (message ?? "").Trim(),
                    status = "New",
                    adminNotes = "",
                    createdAt = now,
                    updatedAt = now
                };

                _state.enquiries.Insert(0, enquiry);
                LogActivityLocked("enquiry", "New Enquiry " + enquiry.id,
                    (num != null ? num.formattedNumber + " — " : "General enquiry — ") + enquiry.customerName,
                    enquiry.customerName);
                SaveLocked();
                return enquiry;
            }
        }

        public Order CreateOrder(string name, string phone, string email, string city, string notes, List<string> numberIds, out string error)
        {
            error = null;
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(phone))
            {
                error = "Customer name and phone number are required to place an order.";
                return null;
            }
            if (numberIds == null || numberIds.Count == 0)
            {
                error = "Your cart is empty.";
                return null;
            }

            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                var uniqueIds = numberIds.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
                var selectedNumbers = new List<VipNumber>();

                foreach (var id in uniqueIds)
                {
                    var n = _state.numbers.FirstOrDefault(x => !x.isDeleted && string.Equals(x.id, id, StringComparison.OrdinalIgnoreCase));
                    if (n == null)
                    {
                        error = "One or more selected numbers are no longer in the catalog.";
                        return null;
                    }
                    if (n.status != "Available")
                    {
                        error = "Number " + n.formattedNumber + " is currently " + n.status + " and cannot be ordered.";
                        return null;
                    }
                    selectedNumbers.Add(n);
                }

                string now = DateTime.UtcNow.ToString("o");
                decimal total = selectedNumbers.Sum(x => x.price);
                var customer = UpsertCustomerLocked(name.Trim(), phone.Trim(), (email ?? "").Trim(), (city ?? "").Trim(), true, false, total, now);

                var items = selectedNumbers.Select(n =>
                {
                    Category cat;
                    catById.TryGetValue(n.categoryId ?? "", out cat);
                    return new OrderItem
                    {
                        numberId = n.id,
                        rawNumber = n.rawNumber,
                        formattedNumber = n.formattedNumber,
                        categoryName = cat != null ? cat.name : "VIP Numbers",
                        price = n.price
                    };
                }).ToList();

                var order = new Order
                {
                    id = "ORD-" + (_state.nextOrderSeq++),
                    customerId = customer.id,
                    customerName = name.Trim(),
                    phone = phone.Trim(),
                    email = (email ?? "").Trim(),
                    city = (city ?? "").Trim(),
                    notes = (notes ?? "").Trim(),
                    items = items,
                    totalAmount = total,
                    status = "Pending",
                    createdAt = now,
                    updatedAt = now
                };

                // Reserve ordered numbers atomically
                foreach (var n in selectedNumbers)
                {
                    n.status = "Reserved";
                    n.updatedAt = now;
                }

                _state.orders.Insert(0, order);
                LogActivityLocked("order", "New Order " + order.id,
                    items.Count + " number(s) reserved by " + order.customerName + " (" + _state.settings.currencySymbol + total.ToString("N0") + ")",
                    order.customerName);
                SaveLocked();
                return order;
            }
        }

        private Customer UpsertCustomerLocked(string name, string phone, string email, string city, bool isOrder, bool isEnquiry, decimal orderAmount, string now)
        {
            string cleanPhone = CryptoHelper.ExtractDigits(phone);
            var existing = _state.customers.FirstOrDefault(c =>
                (!string.IsNullOrEmpty(cleanPhone) && CryptoHelper.ExtractDigits(c.phone) == cleanPhone) ||
                (!string.IsNullOrEmpty(email) && string.Equals(c.email, email, StringComparison.OrdinalIgnoreCase)));

            if (existing == null)
            {
                existing = new Customer
                {
                    id = "CUST-" + (_state.nextCustomerSeq++),
                    name = name,
                    phone = phone,
                    email = email,
                    city = city,
                    notes = "",
                    enquiryCount = isEnquiry ? 1 : 0,
                    orderCount = isOrder ? 1 : 0,
                    totalSpend = isOrder ? orderAmount : 0,
                    createdAt = now,
                    lastActivityAt = now
                };
                _state.customers.Insert(0, existing);
            }
            else
            {
                if (!string.IsNullOrWhiteSpace(name)) existing.name = name;
                if (!string.IsNullOrWhiteSpace(email)) existing.email = email;
                if (!string.IsNullOrWhiteSpace(city)) existing.city = city;
                if (isEnquiry) existing.enquiryCount++;
                if (isOrder)
                {
                    existing.orderCount++;
                    existing.totalSpend += orderAmount;
                }
                existing.lastActivityAt = now;
            }
            return existing;
        }

        // --- AUTH ---
        public AdminUser VerifyAdminCredentials(string username, string password)
        {
            lock (_lock)
            {
                var admin = _state.admins.FirstOrDefault(a =>
                    string.Equals(a.username, (username ?? "").Trim(), StringComparison.OrdinalIgnoreCase));
                if (admin == null) return null;
                if (!CryptoHelper.VerifyPassword(password ?? "", admin.passwordSalt, admin.passwordHash))
                    return null;
                LogActivityLocked("auth", "Admin Sign-In", "Authenticated session started for " + admin.username, admin.username);
                SaveLocked();
                return admin;
            }
        }

        // --- ADMIN OVERVIEW ---
        public object GetAdminOverview()
        {
            lock (_lock)
            {
                var active = _state.numbers.Where(n => !n.isDeleted).ToList();
                return new
                {
                    totalNumbers = active.Count,
                    availableNumbers = active.Count(n => n.status == "Available"),
                    soldNumbers = active.Count(n => n.status == "Sold"),
                    reservedNumbers = active.Count(n => n.status == "Reserved"),
                    unavailableNumbers = active.Count(n => n.status == "Unavailable"),
                    archivedNumbers = _state.numbers.Count(n => n.isDeleted),
                    totalCategories = _state.categories.Count(c => !c.isSystemAll),
                    activeCategories = _state.categories.Count(c => c.isActive && !c.isSystemAll),
                    totalEnquiries = _state.enquiries.Count,
                    newEnquiries = _state.enquiries.Count(e => e.status == "New"),
                    totalOrders = _state.orders.Count,
                    pendingOrders = _state.orders.Count(o => o.status == "Pending"),
                    totalCustomers = _state.customers.Count,
                    totalVisitors = _state.totalVisitors,
                    totalLeads = _state.enquiries.Count + _state.orders.Count,
                    inventoryValue = active.Where(n => n.status == "Available").Sum(n => n.price),
                    soldRevenue = active.Where(n => n.status == "Sold").Sum(n => n.price),
                    recentActivities = _state.activities.Take(20).ToList()
                };
            }
        }

        // --- ADMIN NUMBERS CRUD ---
        public List<object> GetAdminNumbers()
        {
            lock (_lock)
            {
                var catById = _state.categories.ToDictionary(c => c.id, c => c);
                return _state.numbers
                    .OrderBy(n => n.isDeleted)
                    .ThenByDescending(n => n.dateAdded)
                    .Select(n => ProjectNumber(n, catById))
                    .ToList();
            }
        }

        public VipNumber CreateNumber(string mobileInput, string categoryId, decimal price, string description, string status, string operatorName, bool isFeatured, string collectionTag, string actor, out string error)
        {
            error = null;
            string digits = CryptoHelper.ExtractDigits(mobileInput);
            if (digits.Length < 6 || digits.Length > 15)
            {
                error = "Mobile number must contain between 6 and 15 digits.";
                return null;
            }
            if (price < 0)
            {
                error = "Price cannot be negative.";
                return null;
            }

            string normalizedStatus = NormalizeStatus(status);
            if (normalizedStatus == null)
            {
                error = "Invalid status. Allowed: Available, Reserved, Sold, Unavailable.";
                return null;
            }

            lock (_lock)
            {
                var duplicate = _state.numbers.FirstOrDefault(n => !n.isDeleted && n.rawNumber == digits);
                if (duplicate != null)
                {
                    error = "Duplicate number: " + duplicate.formattedNumber + " already exists (" + duplicate.id + ").";
                    return null;
                }

                var cat = _state.categories.FirstOrDefault(c => c.id == categoryId || string.Equals(c.slug, categoryId, StringComparison.OrdinalIgnoreCase));
                if (cat == null)
                {
                    error = "Please select a valid category.";
                    return null;
                }

                string now = DateTime.UtcNow.ToString("o");
                var num = new VipNumber
                {
                    id = "NM-" + (_state.nextNumberSeq++),
                    rawNumber = digits,
                    formattedNumber = CryptoHelper.FormatVipNumber(digits),
                    categoryId = cat.id,
                    price = price,
                    description = (description ?? "").Trim(),
                    status = normalizedStatus,
                    operatorName = (operatorName ?? "").Trim(),
                    dateAdded = now,
                    isFeatured = isFeatured,
                    collectionTag = (collectionTag ?? "").Trim(),
                    isDeleted = false,
                    soldAt = normalizedStatus == "Sold" ? now : null,
                    updatedAt = now
                };

                _state.numbers.Insert(0, num);
                LogActivityLocked("number_add", "Added " + num.formattedNumber, "Category: " + cat.name + " · Status: " + num.status, actor);
                SaveLocked();
                return num;
            }
        }

        public VipNumber UpdateNumber(string id, string mobileInput, string categoryId, decimal? price, string description, string status, string operatorName, bool? isFeatured, string collectionTag, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var num = _state.numbers.FirstOrDefault(n => string.Equals(n.id, id, StringComparison.OrdinalIgnoreCase));
                if (num == null)
                {
                    error = "Number record not found.";
                    return null;
                }

                if (!string.IsNullOrWhiteSpace(mobileInput))
                {
                    string digits = CryptoHelper.ExtractDigits(mobileInput);
                    if (digits.Length < 6 || digits.Length > 15)
                    {
                        error = "Mobile number must contain between 6 and 15 digits.";
                        return null;
                    }
                    var dup = _state.numbers.FirstOrDefault(n => !n.isDeleted && n.id != num.id && n.rawNumber == digits);
                    if (dup != null)
                    {
                        error = "Another active record already uses " + dup.formattedNumber + " (" + dup.id + ").";
                        return null;
                    }
                    num.rawNumber = digits;
                    num.formattedNumber = CryptoHelper.FormatVipNumber(digits);
                }

                if (!string.IsNullOrWhiteSpace(categoryId))
                {
                    var cat = _state.categories.FirstOrDefault(c => c.id == categoryId || string.Equals(c.slug, categoryId, StringComparison.OrdinalIgnoreCase));
                    if (cat == null)
                    {
                        error = "Selected category does not exist.";
                        return null;
                    }
                    num.categoryId = cat.id;
                }

                if (price.HasValue)
                {
                    if (price.Value < 0)
                    {
                        error = "Price cannot be negative.";
                        return null;
                    }
                    num.price = price.Value;
                }

                if (description != null) num.description = description.Trim();
                if (operatorName != null) num.operatorName = operatorName.Trim();
                if (collectionTag != null) num.collectionTag = collectionTag.Trim();
                if (isFeatured.HasValue) num.isFeatured = isFeatured.Value;

                string oldStatus = num.status;
                if (!string.IsNullOrWhiteSpace(status))
                {
                    string normalized = NormalizeStatus(status);
                    if (normalized == null)
                    {
                        error = "Invalid status.";
                        return null;
                    }
                    num.status = normalized;
                    if (normalized == "Sold" && oldStatus != "Sold")
                        num.soldAt = DateTime.UtcNow.ToString("o");
                    else if (normalized != "Sold")
                        num.soldAt = null;
                }

                num.updatedAt = DateTime.UtcNow.ToString("o");
                LogActivityLocked("number_edit",
                    oldStatus != num.status ? "Status Changed: " + num.formattedNumber : "Updated " + num.formattedNumber,
                    oldStatus != num.status ? oldStatus + " → " + num.status : "Updated inventory details (" + num.id + ")",
                    actor);
                SaveLocked();
                return num;
            }
        }

        public bool RemoveNumber(string id, bool permanent, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var num = _state.numbers.FirstOrDefault(n => string.Equals(n.id, id, StringComparison.OrdinalIgnoreCase));
                if (num == null)
                {
                    error = "Number record not found.";
                    return false;
                }

                if (permanent)
                {
                    _state.numbers.Remove(num);
                    LogActivityLocked("number_delete", "Permanently Deleted " + num.formattedNumber, "Record " + num.id + " removed permanently.", actor);
                }
                else
                {
                    num.isDeleted = true;
                    num.deletedAt = DateTime.UtcNow.ToString("o");
                    num.updatedAt = num.deletedAt;
                    LogActivityLocked("number_archive", "Archived " + num.formattedNumber, "Soft-deleted from public listings (" + num.id + ").", actor);
                }
                SaveLocked();
                return true;
            }
        }

        public VipNumber RestoreNumber(string id, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var num = _state.numbers.FirstOrDefault(n => string.Equals(n.id, id, StringComparison.OrdinalIgnoreCase));
                if (num == null)
                {
                    error = "Number record not found.";
                    return null;
                }
                var dup = _state.numbers.FirstOrDefault(n => !n.isDeleted && n.id != num.id && n.rawNumber == num.rawNumber);
                if (dup != null)
                {
                    error = "Cannot restore because active record " + dup.id + " already has " + dup.formattedNumber + ".";
                    return null;
                }
                num.isDeleted = false;
                num.deletedAt = null;
                num.updatedAt = DateTime.UtcNow.ToString("o");
                LogActivityLocked("number_restore", "Restored " + num.formattedNumber, "Restored from archive (" + num.id + ").", actor);
                SaveLocked();
                return num;
            }
        }

        // --- ADMIN CATEGORIES ---
        public List<object> GetAdminCategories()
        {
            lock (_lock)
            {
                var nums = _state.numbers.Where(n => !n.isDeleted).ToList();
                return _state.categories
                    .OrderBy(c => c.sortOrder)
                    .Select(c => new
                    {
                        c.id,
                        c.name,
                        c.slug,
                        c.description,
                        c.sortOrder,
                        c.isActive,
                        c.isSystemAll,
                        c.createdAt,
                        totalCount = c.isSystemAll ? nums.Count : nums.Count(n => n.categoryId == c.id),
                        availableCount = c.isSystemAll ? nums.Count(n => n.status == "Available") : nums.Count(n => n.categoryId == c.id && n.status == "Available")
                    })
                    .ToList<object>();
            }
        }

        public Category CreateCategory(string name, string description, string actor, out string error)
        {
            error = null;
            if (string.IsNullOrWhiteSpace(name))
            {
                error = "Category name is required.";
                return null;
            }

            lock (_lock)
            {
                string trimmed = name.Trim();
                string baseSlug = CryptoHelper.Slugify(trimmed);
                if (_state.categories.Any(c => string.Equals(c.name, trimmed, StringComparison.OrdinalIgnoreCase)))
                {
                    error = "A category with this name already exists.";
                    return null;
                }

                string slug = baseSlug;
                int suffix = 2;
                while (_state.categories.Any(c => string.Equals(c.slug, slug, StringComparison.OrdinalIgnoreCase)))
                {
                    slug = baseSlug + "-" + (suffix++);
                }

                int maxOrder = _state.categories.Where(c => !c.isSystemAll).Select(c => c.sortOrder).DefaultIfEmpty(0).Max();
                var cat = new Category
                {
                    id = "CAT-" + (_state.nextCategorySeq++).ToString("D3"),
                    name = trimmed,
                    slug = slug,
                    description = (description ?? "").Trim(),
                    sortOrder = maxOrder + 1,
                    isActive = true,
                    isSystemAll = false,
                    createdAt = DateTime.UtcNow.ToString("o")
                };

                // Keep "All Numbers" at the end by default if desired
                var allCat = _state.categories.FirstOrDefault(c => c.isSystemAll);
                if (allCat != null && allCat.sortOrder <= cat.sortOrder)
                    allCat.sortOrder = cat.sortOrder + 1;

                _state.categories.Add(cat);
                LogActivityLocked("category_add", "Created Category: " + cat.name, "URL: /series/" + cat.slug, actor);
                SaveLocked();
                return cat;
            }
        }

        public Category UpdateCategory(string id, string name, string description, bool? isActive, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var cat = _state.categories.FirstOrDefault(c => string.Equals(c.id, id, StringComparison.OrdinalIgnoreCase));
                if (cat == null)
                {
                    error = "Category not found.";
                    return null;
                }
                if (!string.IsNullOrWhiteSpace(name))
                {
                    string trimmed = name.Trim();
                    if (_state.categories.Any(c => c.id != cat.id && string.Equals(c.name, trimmed, StringComparison.OrdinalIgnoreCase)))
                    {
                        error = "Another category already has this name.";
                        return null;
                    }
                    cat.name = trimmed;
                    if (!cat.isSystemAll)
                    {
                        string baseSlug = CryptoHelper.Slugify(trimmed);
                        string slug = baseSlug;
                        int suffix = 2;
                        while (_state.categories.Any(c => c.id != cat.id && string.Equals(c.slug, slug, StringComparison.OrdinalIgnoreCase)))
                            slug = baseSlug + "-" + (suffix++);
                        cat.slug = slug;
                    }
                }
                if (description != null) cat.description = description.Trim();
                if (isActive.HasValue && !cat.isSystemAll) cat.isActive = isActive.Value;

                LogActivityLocked("category_edit", "Updated Category: " + cat.name, (cat.isActive ? "Active" : "Inactive") + " · /series/" + cat.slug, actor);
                SaveLocked();
                return cat;
            }
        }

        public bool ReorderCategories(List<string> orderedIds, string actor, out string error)
        {
            error = null;
            if (orderedIds == null || orderedIds.Count == 0)
            {
                error = "Ordered category IDs are required.";
                return false;
            }
            lock (_lock)
            {
                int order = 1;
                foreach (var cid in orderedIds)
                {
                    var cat = _state.categories.FirstOrDefault(c => string.Equals(c.id, cid, StringComparison.OrdinalIgnoreCase));
                    if (cat != null)
                        cat.sortOrder = order++;
                }
                foreach (var cat in _state.categories.Where(c => !orderedIds.Contains(c.id)).OrderBy(c => c.sortOrder))
                    cat.sortOrder = order++;

                LogActivityLocked("category_reorder", "Reordered Categories", "Updated storefront display order for " + _state.categories.Count + " categories.", actor);
                SaveLocked();
                return true;
            }
        }

        public bool DeleteCategory(string id, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var cat = _state.categories.FirstOrDefault(c => string.Equals(c.id, id, StringComparison.OrdinalIgnoreCase));
                if (cat == null)
                {
                    error = "Category not found.";
                    return false;
                }
                if (cat.isSystemAll)
                {
                    error = "The system 'All Numbers' series cannot be deleted.";
                    return false;
                }
                int count = _state.numbers.Count(n => !n.isDeleted && n.categoryId == cat.id);
                if (count > 0)
                {
                    error = "Cannot delete category with " + count + " active number(s). Reassign or remove those numbers first, or deactivate the category instead.";
                    return false;
                }
                _state.categories.Remove(cat);
                LogActivityLocked("category_delete", "Removed Category: " + cat.name, "Deleted empty category " + cat.id, actor);
                SaveLocked();
                return true;
            }
        }

        // --- BULK IMPORT / EXPORT ---
        public ImportResult BulkImportRows(List<List<string>> rows, string actor)
        {
            var result = new ImportResult
            {
                errors = new List<ImportErrorRow>(),
                importedIds = new List<string>()
            };

            if (rows == null || rows.Count == 0)
            {
                result.errorCount = 1;
                result.errors.Add(new ImportErrorRow { row = 1, number = "", message = "The uploaded file contains no rows." });
                return result;
            }

            // Determine header mapping
            var header = rows[0].Select(h => (h ?? "").Trim().ToLowerInvariant().Replace(" ", "_")).ToList();
            bool hasHeader = header.Any(h => h.Contains("number") || h.Contains("mobile") || h.Contains("price") || h.Contains("category"));

            int idxNumber = FindCol(header, new[] { "mobile_number", "number", "mobile", "vip_number", "raw_number" }, 0);
            int idxCategory = FindCol(header, new[] { "category", "series", "category_name", "category_id" }, 1);
            int idxPrice = FindCol(header, new[] { "price", "amount", "cost" }, 2);
            int idxStatus = FindCol(header, new[] { "status", "availability", "availability_status" }, 3);
            int idxOperator = FindCol(header, new[] { "operator", "carrier", "network" }, 4);
            int idxFeatured = FindCol(header, new[] { "featured", "is_featured" }, 5);
            int idxCollection = FindCol(header, new[] { "collection", "collection_tag", "tag" }, 6);
            int idxDesc = FindCol(header, new[] { "description", "desc", "notes" }, 7);

            int startRow = hasHeader ? 1 : 0;
            result.totalRows = Math.Max(0, rows.Count - startRow);

            lock (_lock)
            {
                var existingDigits = new HashSet<string>(_state.numbers.Where(n => !n.isDeleted).Select(n => n.rawNumber));
                var seenInBatch = new HashSet<string>();
                string now = DateTime.UtcNow.ToString("o");

                for (int r = startRow; r < rows.Count; r++)
                {
                    int displayRow = r + 1;
                    var row = rows[r];
                    string rawInput = GetCell(row, idxNumber);
                    string digits = CryptoHelper.ExtractDigits(rawInput);

                    if (string.IsNullOrEmpty(digits) || digits.Length < 6 || digits.Length > 15)
                    {
                        result.errorCount++;
                        result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Invalid mobile number (must be 6–15 digits)." });
                        continue;
                    }

                    if (seenInBatch.Contains(digits))
                    {
                        result.skippedCount++;
                        result.errorCount++;
                        result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Duplicate number within import file." });
                        continue;
                    }

                    if (existingDigits.Contains(digits))
                    {
                        result.skippedCount++;
                        result.errorCount++;
                        result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Duplicate number already exists in inventory." });
                        continue;
                    }

                    string catRaw = GetCell(row, idxCategory);
                    Category cat = null;
                    if (!string.IsNullOrWhiteSpace(catRaw))
                    {
                        cat = _state.categories.FirstOrDefault(c =>
                            string.Equals(c.name, catRaw, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(c.slug, catRaw, StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(c.id, catRaw, StringComparison.OrdinalIgnoreCase));
                        if (cat == null)
                        {
                            result.errorCount++;
                            result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Unknown category '" + catRaw + "'." });
                            continue;
                        }
                    }
                    else
                    {
                        cat = _state.categories.FirstOrDefault(c => c.slug == "vip-numbers") ?? _state.categories.FirstOrDefault(c => !c.isSystemAll);
                    }

                    string priceRaw = GetCell(row, idxPrice).Replace(",", "").Replace("₹", "").Replace("$", "").Trim();
                    decimal price;
                    if (!decimal.TryParse(priceRaw, NumberStyles.Any, CultureInfo.InvariantCulture, out price) || price < 0)
                    {
                        result.errorCount++;
                        result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Invalid or missing price '" + GetCell(row, idxPrice) + "'." });
                        continue;
                    }

                    string statusRaw = GetCell(row, idxStatus);
                    string normalizedStatus = string.IsNullOrWhiteSpace(statusRaw) ? "Available" : NormalizeStatus(statusRaw);
                    if (normalizedStatus == null)
                    {
                        result.errorCount++;
                        result.errors.Add(new ImportErrorRow { row = displayRow, number = rawInput, message = "Invalid status '" + statusRaw + "' (use Available, Reserved, Sold, or Unavailable)." });
                        continue;
                    }

                    string featRaw = GetCell(row, idxFeatured).ToLowerInvariant();
                    bool isFeatured = featRaw == "yes" || featRaw == "true" || featRaw == "1";

                    var vip = new VipNumber
                    {
                        id = "NM-" + (_state.nextNumberSeq++),
                        rawNumber = digits,
                        formattedNumber = CryptoHelper.FormatVipNumber(digits),
                        categoryId = cat.id,
                        price = price,
                        description = GetCell(row, idxDesc),
                        status = normalizedStatus,
                        operatorName = GetCell(row, idxOperator),
                        dateAdded = now,
                        isFeatured = isFeatured,
                        collectionTag = GetCell(row, idxCollection),
                        isDeleted = false,
                        soldAt = normalizedStatus == "Sold" ? now : null,
                        updatedAt = now
                    };

                    _state.numbers.Insert(0, vip);
                    existingDigits.Add(digits);
                    seenInBatch.Add(digits);
                    result.importedCount++;
                    result.importedIds.Add(vip.id);
                }

                if (result.importedCount > 0)
                {
                    LogActivityLocked("bulk_import", "Bulk Imported " + result.importedCount + " Numbers",
                        "Imported: " + result.importedCount + ", Errors/Duplicates: " + result.errorCount, actor);
                    SaveLocked();
                }
            }

            return result;
        }

        public string ExportInventoryCsv(bool includeArchived)
        {
            lock (_lock)
            {
                var catMap = _state.categories.ToDictionary(c => c.id, c => c.name);
                var list = includeArchived
                    ? _state.numbers.OrderByDescending(n => n.dateAdded).ToList()
                    : _state.numbers.Where(n => !n.isDeleted).OrderByDescending(n => n.dateAdded).ToList();
                return ImportExport.BuildCsvExport(list, catMap);
            }
        }

        // --- ENQUIRIES, ORDERS, CUSTOMERS, SETTINGS ---
        public List<Enquiry> GetAdminEnquiries()
        {
            lock (_lock) { return _state.enquiries.ToList(); }
        }

        public Enquiry UpdateEnquiry(string id, string status, string adminNotes, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var enq = _state.enquiries.FirstOrDefault(e => string.Equals(e.id, id, StringComparison.OrdinalIgnoreCase));
                if (enq == null) { error = "Enquiry not found."; return null; }
                if (!string.IsNullOrWhiteSpace(status)) enq.status = status.Trim();
                if (adminNotes != null) enq.adminNotes = adminNotes.Trim();
                enq.updatedAt = DateTime.UtcNow.ToString("o");
                LogActivityLocked("enquiry_update", "Updated Enquiry " + enq.id, "Status: " + enq.status, actor);
                SaveLocked();
                return enq;
            }
        }

        public List<Order> GetAdminOrders()
        {
            lock (_lock) { return _state.orders.ToList(); }
        }

        public Order UpdateOrder(string id, string status, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                var ord = _state.orders.FirstOrDefault(o => string.Equals(o.id, id, StringComparison.OrdinalIgnoreCase));
                if (ord == null) { error = "Order not found."; return null; }
                string prev = ord.status;
                if (!string.IsNullOrWhiteSpace(status))
                {
                    ord.status = status.Trim();
                    string now = DateTime.UtcNow.ToString("o");
                    if (ord.status == "Completed")
                    {
                        foreach (var item in ord.items)
                        {
                            var n = _state.numbers.FirstOrDefault(x => x.id == item.numberId);
                            if (n != null)
                            {
                                n.status = "Sold";
                                n.soldAt = now;
                                n.updatedAt = now;
                            }
                        }
                    }
                    else if (ord.status == "Cancelled" && prev != "Cancelled")
                    {
                        foreach (var item in ord.items)
                        {
                            var n = _state.numbers.FirstOrDefault(x => x.id == item.numberId);
                            if (n != null && n.status == "Reserved")
                            {
                                n.status = "Available";
                                n.updatedAt = now;
                            }
                        }
                    }
                }
                ord.updatedAt = DateTime.UtcNow.ToString("o");
                LogActivityLocked("order_update", "Order " + ord.id + " → " + ord.status, "Customer: " + ord.customerName, actor);
                SaveLocked();
                return ord;
            }
        }

        public List<Customer> GetAdminCustomers()
        {
            lock (_lock) { return _state.customers.ToList(); }
        }

        public Customer SaveCustomer(string id, string name, string phone, string email, string city, string notes, string actor, out string error)
        {
            error = null;
            if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(phone))
            {
                error = "Customer name and phone are required.";
                return null;
            }
            lock (_lock)
            {
                string now = DateTime.UtcNow.ToString("o");
                if (!string.IsNullOrWhiteSpace(id))
                {
                    var cust = _state.customers.FirstOrDefault(c => string.Equals(c.id, id, StringComparison.OrdinalIgnoreCase));
                    if (cust == null) { error = "Customer not found."; return null; }
                    cust.name = name.Trim();
                    cust.phone = phone.Trim();
                    cust.email = (email ?? "").Trim();
                    cust.city = (city ?? "").Trim();
                    cust.notes = (notes ?? "").Trim();
                    cust.lastActivityAt = now;
                    LogActivityLocked("customer_edit", "Updated Customer " + cust.id, cust.name, actor);
                    SaveLocked();
                    return cust;
                }
                else
                {
                    var cust = new Customer
                    {
                        id = "CUST-" + (_state.nextCustomerSeq++),
                        name = name.Trim(),
                        phone = phone.Trim(),
                        email = (email ?? "").Trim(),
                        city = (city ?? "").Trim(),
                        notes = (notes ?? "").Trim(),
                        enquiryCount = 0,
                        orderCount = 0,
                        totalSpend = 0,
                        createdAt = now,
                        lastActivityAt = now
                    };
                    _state.customers.Insert(0, cust);
                    LogActivityLocked("customer_add", "Added Customer " + cust.id, cust.name, actor);
                    SaveLocked();
                    return cust;
                }
            }
        }

        public StoreSettings UpdateSettings(StoreSettings updated, string newPassword, string currentPassword, string username, string actor, out string error)
        {
            error = null;
            lock (_lock)
            {
                if (!string.IsNullOrWhiteSpace(newPassword))
                {
                    var admin = _state.admins.FirstOrDefault(a => string.Equals(a.username, username, StringComparison.OrdinalIgnoreCase));
                    if (admin == null || !CryptoHelper.VerifyPassword(currentPassword ?? "", admin.passwordSalt, admin.passwordHash))
                    {
                        error = "Current admin password is incorrect.";
                        return null;
                    }
                    if (newPassword.Length < 8)
                    {
                        error = "New password must be at least 8 characters.";
                        return null;
                    }
                    string newSalt = CryptoHelper.GenerateSalt();
                    admin.passwordSalt = newSalt;
                    admin.passwordHash = CryptoHelper.HashPassword(newPassword, newSalt);
                    LogActivityLocked("security", "Admin Password Updated", "Password rotated for " + admin.username, actor);
                }

                if (updated != null)
                {
                    if (!string.IsNullOrWhiteSpace(updated.businessName)) _state.settings.businessName = updated.businessName.Trim();
                    if (updated.tagline != null) _state.settings.tagline = updated.tagline.Trim();
                    if (!string.IsNullOrWhiteSpace(updated.whatsappNumber)) _state.settings.whatsappNumber = CryptoHelper.ExtractDigits(updated.whatsappNumber);
                    if (!string.IsNullOrWhiteSpace(updated.phoneNumber)) _state.settings.phoneNumber = updated.phoneNumber.Trim();
                    if (updated.email != null) _state.settings.email = updated.email.Trim();
                    if (updated.address != null) _state.settings.address = updated.address.Trim();
                    if (!string.IsNullOrWhiteSpace(updated.currencySymbol)) _state.settings.currencySymbol = updated.currencySymbol.Trim();
                    if (updated.supportHours != null) _state.settings.supportHours = updated.supportHours.Trim();
                    LogActivityLocked("settings", "Store Settings Saved", "Updated business contact & concierge details.", actor);
                }

                SaveLocked();
                return CloneSettings(_state.settings);
            }
        }

        private static string NormalizeStatus(string status)
        {
            switch ((status ?? "").Trim().ToLowerInvariant())
            {
                case "available": return "Available";
                case "reserved": return "Reserved";
                case "sold": return "Sold";
                case "unavailable": return "Unavailable";
                default: return null;
            }
        }

        private static int FindCol(List<string> header, string[] candidates, int fallback)
        {
            for (int i = 0; i < header.Count; i++)
            {
                foreach (var c in candidates)
                {
                    if (header[i] == c) return i;
                }
            }
            return fallback;
        }

        private static string GetCell(List<string> row, int idx)
        {
            if (idx < 0 || idx >= row.Count) return "";
            return (row[idx] ?? "").Trim();
        }
    }
}
