import { Metadata } from "next";
import DashboardClient from "./_components/dashboard-client";

export const metadata: Metadata = {
  title: "E-Learning Eduvance | Dashboard Siswa",
};

export default function DashboardSiswaPage() {
  return <DashboardClient />;
}
