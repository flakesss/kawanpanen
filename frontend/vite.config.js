import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// host: true supaya halaman bisa dibuka dari HP di jaringan yang sama.
export default defineConfig({ plugins: [react()], server: { host: true } });
