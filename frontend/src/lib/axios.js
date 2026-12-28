import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL || "/api";
const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, "");
const apiBaseUrl = normalizedApiUrl.endsWith("/api") ? normalizedApiUrl : `${normalizedApiUrl}/api`;

const axiosInstance = axios.create({
    baseURL: apiBaseUrl,
    withCredentials: true
});

export default axiosInstance;
