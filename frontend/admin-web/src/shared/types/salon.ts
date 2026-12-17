export type DashboardData = {
  today_revenue: string;
  month_revenue: string;
  commissions_total: string;
  services_today: number;
};
export type Employee = {
  id: string;
  full_name: string;
  specialty: string | null;
  phone: string | null;
  commission_percent: string | null;
  is_active: boolean;
};
export type SalonService = {
  id: string;
  name: string;
  description: string | null;
  suggested_price: string;
  is_active: boolean;
};
export type ServiceRecord = {
  id: string;
  full_name: string;
  service_name_snapshot: string;
  performed_at: string;
  amount_charged: string;
  worker_commission: string;
  status: string;
};
export type Settlement = {
  id: string;
  employee_id: string;
  full_name: string;
  period_start: string;
  period_end: string;
  commission_total: string;
  advances_total: string;
  amount_paid: string;
  status: "PENDING" | "PARTIAL" | "PAID";
};
