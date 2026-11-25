using System;
using System.Collections.Generic;

namespace NumberMania
{
    public class Category
    {
        public string id { get; set; }
        public string name { get; set; }
        public string slug { get; set; }
        public string description { get; set; }
        public int sortOrder { get; set; }
        public bool isActive { get; set; }
        public bool isSystemAll { get; set; }
        public string createdAt { get; set; }
    }

    public class VipNumber
    {
        public string id { get; set; }
        public string rawNumber { get; set; }
        public string formattedNumber { get; set; }
        public string categoryId { get; set; }
        public decimal price { get; set; }
        public string description { get; set; }
        public string status { get; set; } // Available, Reserved, Sold, Unavailable
        public string operatorName { get; set; }
        public string dateAdded { get; set; }
        public bool isFeatured { get; set; }
        public string collectionTag { get; set; }
        public bool isDeleted { get; set; }
        public string deletedAt { get; set; }
        public string soldAt { get; set; }
        public string updatedAt { get; set; }
    }

    public class Enquiry
    {
        public string id { get; set; }
        public string customerId { get; set; }
        public string customerName { get; set; }
        public string phone { get; set; }
        public string email { get; set; }
        public string numberId { get; set; }
        public string rawNumber { get; set; }
        public string formattedNumber { get; set; }
        public string source { get; set; } // Contact Form, Number Detail, WhatsApp, Call
        public string message { get; set; }
        public string status { get; set; } // New, Contacted, Converted, Closed
        public string adminNotes { get; set; }
        public string createdAt { get; set; }
        public string updatedAt { get; set; }
    }

    public class OrderItem
    {
        public string numberId { get; set; }
        public string rawNumber { get; set; }
        public string formattedNumber { get; set; }
        public string categoryName { get; set; }
        public decimal price { get; set; }
    }

    public class Order
    {
        public string id { get; set; }
        public string customerId { get; set; }
        public string customerName { get; set; }
        public string phone { get; set; }
        public string email { get; set; }
        public string city { get; set; }
        public string notes { get; set; }
        public List<OrderItem> items { get; set; }
        public decimal totalAmount { get; set; }
        public string status { get; set; } // Pending, Confirmed, Completed, Cancelled
        public string createdAt { get; set; }
        public string updatedAt { get; set; }
    }

    public class Customer
    {
        public string id { get; set; }
        public string name { get; set; }
        public string phone { get; set; }
        public string email { get; set; }
        public string city { get; set; }
        public string notes { get; set; }
        public int enquiryCount { get; set; }
        public int orderCount { get; set; }
        public decimal totalSpend { get; set; }
        public string createdAt { get; set; }
        public string lastActivityAt { get; set; }
    }

    public class ActivityLog
    {
        public string id { get; set; }
        public string type { get; set; }
        public string title { get; set; }
        public string detail { get; set; }
        public string actor { get; set; }
        public string timestamp { get; set; }
    }

    public class AdminUser
    {
        public string id { get; set; }
        public string username { get; set; }
        public string displayName { get; set; }
        public string passwordSalt { get; set; }
        public string passwordHash { get; set; }
        public string role { get; set; }
    }

    public class StoreSettings
    {
        public string businessName { get; set; }
        public string tagline { get; set; }
        public string whatsappNumber { get; set; }
        public string phoneNumber { get; set; }
        public string email { get; set; }
        public string address { get; set; }
        public string currencySymbol { get; set; }
        public string supportHours { get; set; }
    }

    public class DatabaseState
    {
        public int nextNumberSeq { get; set; }
        public int nextCategorySeq { get; set; }
        public int nextEnquirySeq { get; set; }
        public int nextOrderSeq { get; set; }
        public int nextCustomerSeq { get; set; }
        public long totalVisitors { get; set; }
        public List<string> visitorSessions { get; set; }
        public StoreSettings settings { get; set; }
        public List<AdminUser> admins { get; set; }
        public List<Category> categories { get; set; }
        public List<VipNumber> numbers { get; set; }
        public List<Enquiry> enquiries { get; set; }
        public List<Order> orders { get; set; }
        public List<Customer> customers { get; set; }
        public List<ActivityLog> activities { get; set; }
    }

    public class ImportErrorRow
    {
        public int row { get; set; }
        public string number { get; set; }
        public string message { get; set; }
    }

    public class ImportResult
    {
        public int totalRows { get; set; }
        public int importedCount { get; set; }
        public int skippedCount { get; set; }
        public int errorCount { get; set; }
        public List<ImportErrorRow> errors { get; set; }
        public List<string> importedIds { get; set; }
    }
}
