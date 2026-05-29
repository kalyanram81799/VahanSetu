package com.returntripoptimizer.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.returntripoptimizer.service.TableStore;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ApiController {

  private final TableStore tableStore;

  public ApiController(TableStore tableStore) {
    this.tableStore = tableStore;
  }

  @GetMapping("/health")
  public Map<String, String> health() {
    return Map.of("status", "ok", "service", "return-trip-optimizer-backend");
  }

  @GetMapping("/{table}")
  public List<Map<String, Object>> list(
      @org.springframework.web.bind.annotation.PathVariable String table,
      @RequestParam MultiValueMap<String, String> queryParams) {
    return tableStore.query(table, queryParams);
  }

  @PostMapping("/{table}")
  public List<Map<String, Object>> insert(
      @org.springframework.web.bind.annotation.PathVariable String table,
      @RequestParam(defaultValue = "false") boolean upsert,
      @RequestBody(required = false) JsonNode body) {
    return tableStore.insert(table, body, upsert);
  }

  @PatchMapping("/{table}")
  public List<Map<String, Object>> update(
      @org.springframework.web.bind.annotation.PathVariable String table,
      @RequestBody(required = false) JsonNode body,
      @RequestParam MultiValueMap<String, String> queryParams) {
    return tableStore.update(table, body, queryParams);
  }

  @DeleteMapping("/{table}")
  public ResponseEntity<Map<String, Object>> delete(
      @org.springframework.web.bind.annotation.PathVariable String table,
      @RequestParam MultiValueMap<String, String> queryParams) {
    int deleted = tableStore.delete(table, queryParams);
    return ResponseEntity.ok(Map.of("deleted", deleted));
  }
}