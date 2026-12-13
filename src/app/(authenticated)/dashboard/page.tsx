import { DashboardView } from "@/features/dashboard/DashboardView";
import { useDashboard } from "@/features/dashboard/useDashboard";
import { useRouterLink } from "@/lib/routerLink";

const Dashboard = () => {
  const { state, retry } = useDashboard();
  return <DashboardView state={state} link={useRouterLink()} onRetry={retry} />;
};

export default Dashboard;
