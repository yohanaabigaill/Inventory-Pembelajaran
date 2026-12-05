import React, { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { authRoutes } from "./routes/authRoutes";
import { ProtectedRoute } from "./components/ProtectedRoute";
import Dashboard from "./pages/admin-superadmin/Dashboard";
import DataModul from "./pages/admin-superadmin/DataModul";
import JenisModul from "./pages/admin-superadmin/JenisModul";
import StokOpname from "./pages/admin-superadmin/StokOpname";
import VerifikasiStokOpname from "./pages/admin-superadmin/VerifikasiStokOpname";
import ModulMasuk from "./pages/admin-superadmin/ModulMasuk";
import VerifikasiPembayaran from "./pages/admin-superadmin/VerifikasiPembayaran";
import StatusPengiriman from "./pages/admin-superadmin/StatusPengiriman";
import Profile from "./pages/admin-superadmin/Profile";
import LaporanStok from "./pages/admin-superadmin/LaporanStok";
import KatalogModul from "./pages/peserta/KatalogModul";
import PesananSaya from "./pages/peserta/PesananSaya";
import Keranjang from "./pages/peserta/Keranjang";
import Checkout from "./pages/peserta/Checkout";
import DetailPesanan from "./pages/peserta/DetailPesanan";
import './index.css';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

const PENGELOLA_ROLES = ['super_admin', 'admin'];
const SUPER_ADMIN_ROLES = ['super_admin'];
const ADMIN_ROLES = ['admin'];
const PESERTA_ROLES = ['peserta'];
const ALL_ROLES = ['super_admin', 'admin', 'peserta'];

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {authRoutes}

        {/* Admin & Super Admin */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/jenis-modul"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <JenisModul />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data-modul"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <DataModul />
            </ProtectedRoute>
          }
        />
        <Route
          path="/modul-masuk"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <ModulMasuk />
            </ProtectedRoute>
          }
        />
        <Route
          path="/stok-opname"
          element={
            <ProtectedRoute allowedRoles={ADMIN_ROLES}>
              <StokOpname />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verifikasi-stok-opname"
          element={
            <ProtectedRoute allowedRoles={SUPER_ADMIN_ROLES}>
              <VerifikasiStokOpname />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pesanan-kirim"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <VerifikasiPembayaran />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verifikasi-pembayaran"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <VerifikasiPembayaran />
            </ProtectedRoute>
          }
        />
        <Route
          path="/status-pengiriman"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <StatusPengiriman />
            </ProtectedRoute>
          }
        />
        <Route
          path="/laporan-stok"
          element={
            <ProtectedRoute allowedRoles={PENGELOLA_ROLES}>
              <LaporanStok />
            </ProtectedRoute>
          }
        />

        {/* Peserta */}
        <Route
          path="/katalog-modul"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <KatalogModul />
            </ProtectedRoute>
          }
        />
        <Route
          path="/keranjang"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <Keranjang />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/konfirmasi-pesanan"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pesanan"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <PesananSaya />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pesanan/:id"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <DetailPesanan />
            </ProtectedRoute>
          }
        />
        <Route
          path="/detail-pesanan/:id"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <DetailPesanan />
            </ProtectedRoute>
          }
        />
        <Route
          path="/detail-pesanan"
          element={
            <ProtectedRoute allowedRoles={PESERTA_ROLES}>
              <DetailPesanan />
            </ProtectedRoute>
          }
        />

        {/* Semua Role Terautentikasi */}
        <Route
          path="/profil"
          element={
            <ProtectedRoute allowedRoles={ALL_ROLES}>
              <Profile />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
