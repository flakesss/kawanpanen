import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const alamat = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL;
  // Tanpa alamat HTTPS, halaman di Vercel selalu menampilkan "Internet terputus". Lebih baik deploy-nya yang gagal.
  if (command === 'build' && process.env.VERCEL && !alamat?.startsWith('https://')) {
    throw new Error('Isi VITE_API_URL di Vercel dengan alamat HTTPS backend');
  }
  // host: true supaya halaman bisa dibuka dari HP di jaringan yang sama.
  return { plugins: [react()], server: { host: true } };
});
