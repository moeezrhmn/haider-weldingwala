import API from "./axios";

const unwrap = (error) => {
  throw error.response?.data || { message: error.message };
};

const biometricService = {
  getStatus: () => API.get("/biometric/status").then((r) => r.data).catch(unwrap),

  syncNow: () => API.post("/biometric/sync").then((r) => r.data).catch(unwrap),

  getDeviceUsers: () => API.get("/biometric/device-users").then((r) => r.data).catch(unwrap),

  // biometricId "" unlinks the worker
  mapLabor: (laborId, biometricId) =>
    API.put(`/biometric/map/${laborId}`, { biometricId }).then((r) => r.data).catch(unwrap),

  getDevice: () => API.get("/biometric/device").then((r) => r.data).catch(unwrap),

  // commKey: leave undefined to keep the saved key
  saveDevice: (device) => API.put("/biometric/device", device).then((r) => r.data).catch(unwrap),

  testDevice: (device) => API.post("/biometric/device/test", device).then((r) => r.data).catch(unwrap),

  // Month-end file from the machine. preview = true only reads it, nothing is saved
  importCsv: (csv, { preview = false, dateOrder = "auto" } = {}) =>
    API.post("/biometric/import-csv", { csv, preview, dateOrder }).then((r) => r.data).catch(unwrap),

  recalculateAll: () => API.post("/biometric/recalculate").then((r) => r.data).catch(unwrap),

  getSettings: () => API.get("/biometric/settings").then((r) => r.data).catch(unwrap),

  saveSettings: (settings) =>
    API.put("/biometric/settings", settings).then((r) => r.data).catch(unwrap),

  // Per-worker duty rules (null = use company default)
  getDuty: () => API.get("/biometric/duty").then((r) => r.data).catch(unwrap),

  saveDuty: (laborId, duty) =>
    API.put(`/biometric/duty/${laborId}`, duty).then((r) => r.data).catch(unwrap),

  getSummary: (date) =>
    API.get("/biometric/summary", { params: date ? { date } : {} }).then((r) => r.data).catch(unwrap),

  getLogs: (date) =>
    API.get("/biometric/logs", { params: date ? { date } : {} }).then((r) => r.data).catch(unwrap),
};

export default biometricService;
