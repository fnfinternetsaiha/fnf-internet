import {
  LayoutDashboard,
  Users,
  CreditCard,
  RefreshCw,
  AlertCircle,
  MapPin,
  BookOpen,
  UserCheck,
} from "lucide-react";

export const NAV_ITEMS = [
  { name: "Overview", href: "/admin", icon: LayoutDashboard },
  { name: "Customers", href: "/customers", icon: Users },
  { name: "Payments", href: "/payments", icon: CreditCard },
  { name: "Recharge Queue", href: "/recharge-queue", icon: RefreshCw },
  { name: "Complaints / LOS", href: "/complaints", icon: AlertCircle },
  { name: "Network Map", href: "/network-map", icon: MapPin },
  { name: "Cashbook", href: "/cashbook", icon: BookOpen },
  { name: "Staff & Roles", href: "/staff", icon: UserCheck },
];