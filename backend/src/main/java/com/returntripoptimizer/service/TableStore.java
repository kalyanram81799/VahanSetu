package com.returntripoptimizer.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.util.MultiValueMap;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class TableStore {

  private final Map<String, CopyOnWriteArrayList<Map<String, Object>>> tables = new ConcurrentHashMap<>();
  private final ObjectMapper objectMapper = new ObjectMapper();
  private final SeedData seedData = createSeedData();

  public TableStore() {
    tables.put("users", new CopyOnWriteArrayList<>(seedData.users()));
    tables.put("loads", new CopyOnWriteArrayList<>(seedData.loads()));
    tables.put("ratings", new CopyOnWriteArrayList<>(seedData.ratings()));
    tables.put("audit_logs", new CopyOnWriteArrayList<>(seedData.auditLogs()));
    tables.put("driver_recruitments", new CopyOnWriteArrayList<>(seedData.recruitments()));
  }

  public List<Map<String, Object>> query(String table, MultiValueMap<String, String> queryParams) {
    List<Map<String, Object>> rows = snapshot(table);
    rows = rows.stream().filter(row -> matches(row, queryParams)).map(this::copyRow).toList();

    String order = first(queryParams, "order");
    if (order != null && !order.isBlank()) {
      rows = sort(rows, order);
    }

    int offset = parseInt(first(queryParams, "offset"), 0);
    int limit = parseInt(first(queryParams, "limit"), rows.size());
    int fromIndex = Math.min(Math.max(offset, 0), rows.size());
    int toIndex = Math.min(fromIndex + Math.max(limit, 0), rows.size());
    return new ArrayList<>(rows.subList(fromIndex, toIndex));
  }

  public List<Map<String, Object>> insert(String table, JsonNode body, boolean upsert) {
    CopyOnWriteArrayList<Map<String, Object>> rows = tableRows(table);
    List<Map<String, Object>> incoming = toRows(body);
    List<Map<String, Object>> inserted = new ArrayList<>();

    for (Map<String, Object> row : incoming) {
      Map<String, Object> copy = normalizeRow(row, table);
      if (upsert && copy.containsKey("id")) {
        removeById(rows, String.valueOf(copy.get("id")));
      }
      rows.add(copy);
      inserted.add(copyRow(copy));
    }

    return inserted;
  }

  public List<Map<String, Object>> update(String table, JsonNode body, MultiValueMap<String, String> queryParams) {
    CopyOnWriteArrayList<Map<String, Object>> rows = tableRows(table);
    Map<String, Object> patch = body == null || body.isNull() ? Map.of() : objectMapper.convertValue(body, Map.class);
    List<Map<String, Object>> updated = new ArrayList<>();

    for (Map<String, Object> row : rows) {
      if (matches(row, queryParams)) {
        row.putAll(patch);
        updated.add(copyRow(row));
      }
    }

    return updated;
  }

  public int delete(String table, MultiValueMap<String, String> queryParams) {
    CopyOnWriteArrayList<Map<String, Object>> rows = tableRows(table);
    List<Map<String, Object>> matches = rows.stream().filter(row -> matches(row, queryParams)).toList();
    rows.removeAll(matches);
    return matches.size();
  }

  private CopyOnWriteArrayList<Map<String, Object>> tableRows(String table) {
    return tables.computeIfAbsent(resolveTableName(table), key -> new CopyOnWriteArrayList<>());
  }

  private List<Map<String, Object>> snapshot(String table) {
    return tableRows(table).stream().map(this::copyRow).toList();
  }

  private String resolveTableName(String table) {
    if ("drivers".equals(table)) {
      return "users";
    }
    return table;
  }

  private boolean matches(Map<String, Object> row, MultiValueMap<String, String> queryParams) {
    if (queryParams == null || queryParams.isEmpty()) {
      return true;
    }

    String orExpression = first(queryParams, "or");
    if (orExpression != null && !orExpression.isBlank() && !matchesOr(row, orExpression)) {
      return false;
    }

    for (String key : queryParams.keySet()) {
      if (List.of("order", "limit", "offset", "single", "select", "upsert", "or").contains(key)) {
        continue;
      }

      String value = first(queryParams, key);
      if (value == null) {
        continue;
      }

      if (key.startsWith("eq_")) {
        if (!equalsValue(row.get(key.substring(3)), value)) {
          return false;
        }
      } else if (key.startsWith("neq_")) {
        if (equalsValue(row.get(key.substring(4)), value)) {
          return false;
        }
      } else if (key.startsWith("gte_")) {
        if (!greaterThanOrEqual(row.get(key.substring(4)), value)) {
          return false;
        }
      } else if (key.startsWith("lte_")) {
        if (!lessThanOrEqual(row.get(key.substring(4)), value)) {
          return false;
        }
      } else if (key.startsWith("in_")) {
        if (!containsAny(row.get(key.substring(3)), value)) {
          return false;
        }
      } else if (key.startsWith("ilike_")) {
        if (!likeIgnoreCase(row.get(key.substring(6)), value)) {
          return false;
        }
      } else if (key.startsWith("is_")) {
        if (!isValue(row.get(key.substring(3)), value)) {
          return false;
        }
      }
    }

    return true;
  }

  private boolean matchesOr(Map<String, Object> row, String expression) {
    String[] clauses = expression.split(",");
    for (String clause : clauses) {
      String[] parts = clause.split("\\.", 3);
      if (parts.length < 3) {
        continue;
      }

      String field = parts[0];
      String operator = parts[1];
      String value = parts[2];

      if ("is".equals(operator) && isValue(row.get(field), value)) {
        return true;
      }
      if ("eq".equals(operator) && equalsValue(row.get(field), value)) {
        return true;
      }
    }

    return false;
  }

  private boolean equalsValue(Object fieldValue, String expected) {
    if (fieldValue == null) {
      return expected == null || expected.isBlank();
    }
    if (fieldValue instanceof Number number) {
      BigDecimal left = new BigDecimal(number.toString());
      BigDecimal right = toBigDecimal(expected);
      return right != null && left.compareTo(right) == 0;
    }
    return Objects.equals(String.valueOf(fieldValue), expected);
  }

  private boolean greaterThanOrEqual(Object fieldValue, String expected) {
    return compare(fieldValue, expected) >= 0;
  }

  private boolean lessThanOrEqual(Object fieldValue, String expected) {
    return compare(fieldValue, expected) <= 0;
  }

  private int compare(Object fieldValue, String expected) {
    if (fieldValue == null || expected == null) {
      return -1;
    }

    BigDecimal left = toBigDecimal(String.valueOf(fieldValue));
    BigDecimal right = toBigDecimal(expected);
    if (left != null && right != null) {
      return left.compareTo(right);
    }

    return String.valueOf(fieldValue).compareTo(expected);
  }

  private boolean containsAny(Object fieldValue, String expected) {
    if (fieldValue == null || expected == null) {
      return false;
    }
    String actual = String.valueOf(fieldValue);
    for (String candidate : expected.split(",")) {
      if (actual.equals(candidate.trim())) {
        return true;
      }
    }
    return false;
  }

  private boolean likeIgnoreCase(Object fieldValue, String expected) {
    if (fieldValue == null || expected == null) {
      return false;
    }
    return String.valueOf(fieldValue).toLowerCase().contains(expected.toLowerCase().replace("%", ""));
  }

  private boolean isValue(Object fieldValue, String expected) {
    if (expected == null) {
      return fieldValue == null;
    }
    String normalized = expected.trim().toLowerCase();
    if (normalized.isEmpty() || "null".equals(normalized)) {
      return fieldValue == null;
    }
    if ("true".equals(normalized) || "false".equals(normalized)) {
      return fieldValue != null && normalized.equals(String.valueOf(fieldValue).toLowerCase());
    }
    return Objects.equals(String.valueOf(fieldValue), expected);
  }

  private List<Map<String, Object>> sort(List<Map<String, Object>> rows, String order) {
    String[] parts = order.split(":");
    String field = parts[0];
    boolean ascending = parts.length < 2 || !"desc".equalsIgnoreCase(parts[1]);

    Comparator<Map<String, Object>> comparator = Comparator.comparing(
        row -> String.valueOf(row.getOrDefault(field, "")),
        Comparator.nullsFirst(Comparator.naturalOrder()));
    if (!ascending) {
      comparator = comparator.reversed();
    }

    return rows.stream().sorted(comparator).toList();
  }

  private List<Map<String, Object>> toRows(JsonNode body) {
    if (body == null || body.isNull()) {
      return List.of();
    }
    if (body.isArray()) {
      List<Map<String, Object>> rows = new ArrayList<>();
      for (JsonNode node : body) {
        rows.add(objectMapper.convertValue(node, Map.class));
      }
      return rows;
    }
    if (body.has("rows") && body.get("rows").isArray()) {
      List<Map<String, Object>> rows = new ArrayList<>();
      for (JsonNode node : body.get("rows")) {
        rows.add(objectMapper.convertValue(node, Map.class));
      }
      return rows;
    }
    return List.of(objectMapper.convertValue(body, Map.class));
  }

  private Map<String, Object> normalizeRow(Map<String, Object> row, String table) {
    Map<String, Object> copy = new LinkedHashMap<>(row);
    copy.putIfAbsent("id", UUID.randomUUID().toString());
    copy.putIfAbsent("created_at", Instant.now().toString());

    if ("users".equals(resolveTableName(table))) {
      copy.putIfAbsent("approval_status", "active");
      copy.putIfAbsent("preferred_language", "en");
    }

    return copy;
  }

  private void removeById(CopyOnWriteArrayList<Map<String, Object>> rows, String id) {
    rows.removeIf(row -> Objects.equals(String.valueOf(row.get("id")), id));
  }

  private Map<String, Object> copyRow(Map<String, Object> row) {
    return new LinkedHashMap<>(row);
  }

  private String first(MultiValueMap<String, String> queryParams, String key) {
    if (queryParams == null || !queryParams.containsKey(key)) {
      return null;
    }
    return queryParams.getFirst(key);
  }

  private int parseInt(String value, int fallback) {
    try {
      return value == null ? fallback : Integer.parseInt(value);
    } catch (NumberFormatException ex) {
      return fallback;
    }
  }

  private BigDecimal toBigDecimal(String value) {
    try {
      return value == null ? null : new BigDecimal(value);
    } catch (NumberFormatException ex) {
      return null;
    }
  }

    private SeedData createSeedData() {
    String adminId = UUID.randomUUID().toString();
    String shipperId = UUID.randomUUID().toString();
    String driverId = UUID.randomUUID().toString();
    String firstLoadId = UUID.randomUUID().toString();
    String secondLoadId = UUID.randomUUID().toString();

    List<Map<String, Object>> users = List.of(
      row(
        "id", adminId,
        "role", "admin",
        "full_name", "System Admin",
        "phone", "9999999999",
        "password", "admin123",
        "created_at", Instant.now().toString(),
        "approval_status", "active",
        "preferred_language", "en"
      ),
      row(
        "id", shipperId,
        "role", "shipper",
        "full_name", "Demo Shipper",
        "phone", "8888888888",
        "password", "shipper123",
        "created_at", Instant.now().toString(),
        "approval_status", "active",
        "company_name", "Setu Logistics",
        "cargo_types", "Steel, FMCG",
        "business_address", "Hyderabad"
      ),
      row(
        "id", driverId,
        "role", "driver",
        "full_name", "Demo Driver",
        "phone", "7777777777",
        "password", "driver123",
        "created_at", Instant.now().toString(),
        "approval_status", "active",
        "license_status", "approved",
        "license_submitted", true,
        "truck_type", "16-wheeler",
        "truck_capacity", "18 tons",
        "experience_years", "7",
        "license_number", "DL-2026-0001",
        "truck_number", "TS09AB1234",
        "preferred_routes", "Hyderabad-Bengaluru",
        "preferred_locations", "[\"Hyderabad, Telangana\", \"Bangalore, Karnataka\"]"
      )
    );

    List<Map<String, Object>> loads = List.of(
      row(
        "id", firstLoadId,
        "shipper_id", shipperId,
        "driver_id", null,
        "pickup_lat", 17.385,
        "pickup_lng", 78.4867,
        "pickup_city", "Hyderabad, Telangana",
        "drop_lat", 12.9716,
        "drop_lng", 77.5946,
        "drop_city", "Bangalore, Karnataka",
        "status", "available",
        "price", 42000,
        "cargo_type", "Steel",
        "cargo_weight", 18,
        "required_vehicle_type", "16-wheeler",
        "customer_name", "Setu Logistics",
        "customer_phone", "8888888888",
        "created_at", Instant.now().minusSeconds(3600).toString()
      ),
      row(
        "id", secondLoadId,
        "shipper_id", shipperId,
        "driver_id", driverId,
        "pickup_lat", 16.5062,
        "pickup_lng", 80.648,
        "pickup_city", "Vijayawada, Andhra Pradesh",
        "drop_lat", 19.076,
        "drop_lng", 72.8777,
        "drop_city", "Mumbai, Maharashtra",
        "status", "assigned",
        "price", 51000,
        "cargo_type", "FMCG",
        "cargo_weight", 12,
        "required_vehicle_type", "14-wheeler",
        "customer_name", "Demo Retailer",
        "customer_phone", "8888888888",
        "created_at", Instant.now().minusSeconds(7200).toString()
      )
    );

    List<Map<String, Object>> ratings = List.of(
      row(
        "id", UUID.randomUUID().toString(),
        "load_id", secondLoadId,
        "driver_id", driverId,
        "shipper_id", shipperId,
        "rating", 5,
        "comment", "Fast delivery and good communication.",
        "created_at", Instant.now().minusSeconds(1800).toString()
      )
    );

    List<Map<String, Object>> auditLogs = List.of(
      row(
        "id", UUID.randomUUID().toString(),
        "admin_id", adminId,
        "admin_name", "System Admin",
        "action", "seeded_demo_data",
        "target_user_id", adminId,
        "target_user_name", "System Admin",
        "details", "Initial demo data created for local development",
        "created_at", Instant.now().minusSeconds(900).toString()
      )
    );

    List<Map<String, Object>> recruitments = List.of(
      row(
        "id", UUID.randomUUID().toString(),
        "shipper_id", shipperId,
        "driver_id", driverId,
        "load_id", firstLoadId,
        "status", "pending",
        "created_at", Instant.now().minusSeconds(1200).toString()
      )
    );

    return new SeedData(users, loads, ratings, auditLogs, recruitments);
    }

    private record SeedData(
      List<Map<String, Object>> users,
      List<Map<String, Object>> loads,
      List<Map<String, Object>> ratings,
      List<Map<String, Object>> auditLogs,
      List<Map<String, Object>> recruitments) {
    }

  private Map<String, Object> row(Object... values) {
    Map<String, Object> row = new LinkedHashMap<>();
    for (int i = 0; i < values.length; i += 2) {
      row.put(String.valueOf(values[i]), values[i + 1]);
    }
    return row;
  }
}