// Optional Linux Node-API view of the decoded, immutable CSR edge table.
// The descriptor is opened read-only by JS. MAP_PRIVATE protects the
// source if an accidental write through a JS view ever occurs.
#define _POSIX_C_SOURCE 200809L
#include <node_api.h>
#include <stdint.h>
#include <sys/mman.h>
#include <sys/stat.h>

static void release_pages(napi_env env, void *address, void *length) {
  (void)env;
  munmap(address, (size_t)(uintptr_t)length);
}

static napi_value map_links(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2], result;
  int32_t fd;
  uint32_t length;
  struct stat st;
  if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok ||
      argc != 2 || napi_get_value_int32(env, args[0], &fd) != napi_ok ||
      napi_get_value_uint32(env, args[1], &length) != napi_ok ||
      !length || length % sizeof(uint32_t) || fstat(fd, &st) != 0 ||
      !S_ISREG(st.st_mode) || st.st_size != length) {
    napi_throw_error(env, NULL, "Invalid cached graph size or file");
    return NULL;
  }
  void *addr = mmap(NULL, length, PROT_READ | PROT_WRITE, MAP_PRIVATE, fd, 0);
  if (addr == MAP_FAILED) {
    napi_throw_error(env, NULL, "Cannot map graph file");
    return NULL;
  }
  if (napi_create_external_arraybuffer(env, addr, length, release_pages,
                                       (void *)(uintptr_t)length, &result) != napi_ok) {
    munmap(addr, length);
    napi_throw_error(env, NULL, "External ArrayBuffer is unavailable");
    return NULL;
  }
  return result;
}

static napi_value register_module(napi_env env, napi_value exports) {
  napi_value fn;
  if (napi_create_function(env, "mapLinks", NAPI_AUTO_LENGTH, map_links, NULL,
                           &fn) != napi_ok ||
      napi_set_named_property(env, exports, "mapLinks", fn) != napi_ok) {
    napi_throw_error(env, NULL, "Cannot register mapLinks");
    return NULL;
  }
  return exports;
}
NAPI_MODULE(graph_map, register_module)
