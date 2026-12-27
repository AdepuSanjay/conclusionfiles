import axios from 'axios';

export const api = axios.create({ baseURL: 'http://localhost:4000/api', withCredentials: true });
export const messageFrom = (error) => error?.response?.data?.message || 'Something went wrong. Please try again.';
