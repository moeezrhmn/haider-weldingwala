import API from "./axios";

export const getReport = (from, to) =>
  API.get("/reports", { params: { from, to } })
    .then((r) => r.data)
    .catch((e) => {
      throw e.response?.data || { message: e.message };
    });
