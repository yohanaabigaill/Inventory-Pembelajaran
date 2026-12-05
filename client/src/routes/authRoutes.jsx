import React from "react";
import { Route } from "react-router-dom";
import Login from "../pages/auth/Login";
import Register from "../pages/auth/Register";
import ForgotPassword from "../pages/auth/ForgotPassword";
import { GuestRoute } from "../components/ProtectedRoute";

export const authRoutes = (
  <>
    <Route
      path="/"
      element={
        <GuestRoute>
          <Login />
        </GuestRoute>
      }
    />
    <Route
      path="/login"
      element={
        <GuestRoute>
          <Login />
        </GuestRoute>
      }
    />
    <Route
      path="/register"
      element={
        <GuestRoute>
          <Register />
        </GuestRoute>
      }
    />
    <Route
      path="/forgot-password"
      element={
        <GuestRoute>
          <ForgotPassword />
        </GuestRoute>
      }
    />
  </>
);
