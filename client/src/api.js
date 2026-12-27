import axios from 'axios';

const localHosts = ['localhost', '127.0.0.1'];
const apiBaseUrl = localHosts.includes(window.location.hostname) ? 'http://localhost:4000/api' : 'https://conclusionfiles-ksx8.vercel.app/api';

export const api = axios.create({ baseURL: apiBaseUrl, withCredentials: true });
export const messageFrom = (error) => error?.response?.data?.message || 'Something went wrong. Please try again.';
