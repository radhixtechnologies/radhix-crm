import { BrowserRouter as Router, Routes, Route, Navigate, useMatch } from 'react-router-dom';
import { lazy, Suspense, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SidebarProvider, useSidebar } from './context/SidebarContext';
import { QuickActionsProvider } from './context/QuickActionsContext';
import { IndustrySuiteProvider } from './context/IndustrySuiteContext';
import { BrandingProvider } from './context/BrandingContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import Sidebar from './components/common/Sidebar';
import MobileDock from './components/common/MobileDock';
import StageSync from './components/common/StageSync';
import Navbar from './components/common/Navbar';
import TestingNotice from './components/common/TestingNotice';
import Breadcrumbs from './components/common/Breadcrumbs';
import CommandPalette from './components/common/CommandPalette';
import ToastHost from './components/common/ToastHost';
import LiveEventCenter from './components/common/LiveEventCenter';
import ErrorBoundary from './components/common/ErrorBoundary';
import NeedHelpWidget from './components/common/NeedHelpWidget';
import PageSkeleton from './components/common/PageSkeleton';
import WelcomeTourModal from './components/common/WelcomeTourModal';
import SubscriptionBanner from './components/common/SubscriptionBanner';
import PlatformBroadcastBanner from './components/common/PlatformBroadcastBanner';
import KeyboardShortcutsModal from './components/common/KeyboardShortcutsModal';
import OnboardingChecklist from './components/dashboard/OnboardingChecklist';

// Auth
const Login = lazy(() => import('./pages/auth/Login'));
const Signup = lazy(() => import('./pages/auth/Signup'));
const AcceptInvite = lazy(() => import('./pages/auth/AcceptInvite'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const TeamChat = lazy(() => import('./pages/TeamChat'));
const AccountSecurity = lazy(() => import('./pages/auth/AccountSecurity'));
const ChangePassword = lazy(() => import('./pages/auth/ChangePassword'));

// Dashboard
const Dashboard = lazy(() => import('./pages/Dashboard'));
const ReportsDashboard = lazy(() => import('./pages/reports/ReportsDashboard'));

// Employee
const EmployeeProfile = lazy(() => import('./pages/employee/EmployeeProfile'));
const Attendance = lazy(() => import('./pages/employee/Attendance'));
const MyAttendance = lazy(() => import('./pages/employee/MyAttendance'));
const MyLeaves = lazy(() => import('./pages/employee/MyLeaves'));
const HRMLeaves = lazy(() => import('./pages/hrm/HRMLeaves'));
const Leaves = lazy(() => import('./pages/employee/Leaves'));
const Tasks = lazy(() => import('./pages/employee/Tasks'));
const Timesheets = lazy(() => import('./pages/employee/Timesheets'));
const Projects = lazy(() => import('./pages/projects/Projects'));
const DailyWorkUpdates = lazy(() => import('./pages/employee/DailyWorkUpdates'));
const ApprovalsHub = lazy(() => import('./pages/approvals/ApprovalsHub'));
const Announcements = lazy(() => import('./pages/company/Announcements'));
const LeaveBalance = lazy(() => import('./pages/employee/LeaveBalance'));
const Performance = lazy(() => import('./pages/employee/MyPerformanceReview'));
const Payroll = lazy(() => import('./pages/employee/Payroll'));
const Assets = lazy(() => import('./pages/employee/Assets'));
const ExitProcess = lazy(() => import('./pages/employee/ExitProcess'));
const ActivityLogs = lazy(() => import('./pages/employee/ActivityLogs'));
const MySalarySlips = lazy(() => import('./pages/employee/MySalarySlips'));
const Reimbursements = lazy(() => import('./pages/employee/Reimbursements'));
const EmployeeReports = lazy(() => import('./pages/employee/EmployeeReports'));
const EmployeeStatistics = lazy(() => import('./pages/employee/EmployeeStatistics'));
const EmployeeImportExport = lazy(() => import('./pages/employee/EmployeeImportExport'));

// Add Employee
const AddEmployee = lazy(() => import('./pages/Employees/AddEmployee'));
const EditEmployee = lazy(() => import('./pages/Employees/EditEmployee'));

// Finance
const FinanceDashboard = lazy(() => import('./pages/finance/FinanceDashboard'));
const InvoiceList = lazy(() => import('./pages/finance/InvoiceList.jsx'));
const AddInvoice = lazy(() => import('./pages/finance/AddInvoice'));
const InvoiceDetails = lazy(() => import('./pages/finance/InvoiceDetails'));
const ExpenseList = lazy(() => import('./pages/finance/ExpenseList'));
const AddExpense = lazy(() => import('./pages/finance/AddExpense'));
const ExpenseDetail = lazy(() => import('./pages/finance/ExpenseDetail'));
const PayrollList = lazy(() => import('./pages/finance/PayrollList'));
const GeneratePayroll = lazy(() => import('./pages/finance/GeneratePayroll'));
const GenerateSalarySlip = lazy(() => import('./pages/finance/GenerateSalarySlip'));
const SalarySlipList = lazy(() => import('./pages/finance/SalarySlipList'));
const SalaryStructureList = lazy(() => import('./pages/finance/SalaryStructureList'));
const SalaryStructureForm = lazy(() => import('./pages/finance/SalaryStructureForm'));
const SalaryStructureDetail = lazy(() => import('./pages/finance/SalaryStructureDetail'));
const FinanceReports = lazy(() => import('./pages/finance/FinanceReports'));
const TaxSettings = lazy(() => import('./pages/finance/TaxSettings'));
const Payments = lazy(() => import('./pages/finance/Payments'));
const RecordPayment = lazy(() => import('./pages/finance/RecordPayment'));
const PaymentDetails = lazy(() => import('./pages/finance/PaymentDetails'));

// Inventory
const ProductList = lazy(() => import('./pages/inventory/ProductList'));
const AddProduct = lazy(() => import('./pages/inventory/AddProduct'));

// Sales
const SalesPlanner = lazy(() => import('./pages/sales/SalesPlanner'));
const SalesDashboard = lazy(() => import('./pages/sales/SalesDashboard'));
const InstituteAdmissions = lazy(() => import('./pages/institute/InstituteAdmissions'));
const InstituteCourses = lazy(() => import('./pages/institute/InstituteCourses'));
const InstituteFollowups = lazy(() => import('./pages/institute/InstituteFollowups'));
const InstituteStudents = lazy(() => import('./pages/institute/InstituteStudents'));
const InstituteStudentDetails = lazy(() => import('./pages/institute/InstituteStudentDetails'));
const InstituteFees = lazy(() => import('./pages/institute/InstituteFees'));
const InstituteAttendance = lazy(() => import('./pages/institute/InstituteAttendance'));
const InstituteReports = lazy(() => import('./pages/institute/InstituteReports'));
const RealEstateDashboard = lazy(() => import('./pages/realEstate/RealEstateDashboard'));
const RealEstatePropertyDetail = lazy(() => import('./pages/realEstate/RealEstatePropertyDetail'));
const ConstructionDashboard = lazy(() => import('./pages/construction/ConstructionDashboard'));
const HealthcareDashboard = lazy(() => import('./pages/healthcare/HealthcareDashboard'));
const AutomotiveDashboard = lazy(() => import('./pages/automotive/AutomotiveDashboard'));
const TravelDashboard = lazy(() => import('./pages/travel/TravelDashboard'));
const ManufacturingDashboard = lazy(() => import('./pages/manufacturing/ManufacturingDashboard'));
const RestaurantDashboard = lazy(() => import('./pages/restaurant/RestaurantDashboard'));
const SalonDashboard = lazy(() => import('./pages/salon/SalonDashboard'));
const RetailDashboard = lazy(() => import('./pages/retail/RetailDashboard'));
const GymDashboard = lazy(() => import('./pages/gym/GymDashboard'));
const IndustryHub = lazy(() => import('./pages/industry/IndustryHub'));
const IndustryAutomationHub = lazy(() => import('./pages/industry/IndustryAutomationHub'));
const PublicBookingPortal = lazy(() => import('./pages/sales/PublicBookingPortal'));
const MySubscription = lazy(() => import('./pages/subscription/MySubscription'));
const BranchHub = lazy(() => import('./pages/branches/BranchHub'));
const BrandingSettings = lazy(() => import('./pages/settings/BrandingSettings'));
const IntegrationsSettings = lazy(() => import('./pages/settings/IntegrationsSettings'));
const AuditLogViewer = lazy(() => import('./pages/settings/AuditLogViewer'));
const SecurityCenter = lazy(() => import('./pages/settings/SecurityCenter'));
const SetupWizard = lazy(() => import('./pages/settings/SetupWizard'));
const PublicClientPortal = lazy(() => import('./pages/sales/PublicClientPortal'));
const PublicContractView = lazy(() => import('./pages/sales/PublicContractView'));
const RenewalsCenter = lazy(() => import('./pages/sales/RenewalsCenter'));
const ContractsPage = lazy(() => import('./pages/sales/ContractsPage'));
const PartnersPage = lazy(() => import('./pages/sales/PartnersPage'));
const GstComplianceHub = lazy(() => import('./pages/finance/GstComplianceHub'));
const FreelancersHub = lazy(() => import('./pages/sales/FreelancersHub'));
const FreelancerPortal = lazy(() => import('./pages/freelancer/FreelancerPortal'));
const PublicFreelancerForm = lazy(() => import('./pages/freelancer/PublicFreelancerForm'));
const FieldVisitsHub = lazy(() => import('./pages/sales/FieldVisitsHub'));
const SalesTargetsHub = lazy(() => import('./pages/sales/SalesTargetsHub'));
const AiCopilotHub = lazy(() => import('./pages/sales/AiCopilotHub'));
const PaymentRecoveryHub = lazy(() => import('./pages/finance/PaymentRecoveryHub'));
const PosBillingHub = lazy(() => import('./pages/industry/PosBillingHub'));
const RealEstateMatrix = lazy(() => import('./pages/realEstate/RealEstateMatrix'));
const ClinicQueueHub = lazy(() => import('./pages/healthcare/ClinicQueueHub'));
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const PricingPage = lazy(() => import('./pages/public/PricingPage'));
const BookDemoPage = lazy(() => import('./pages/public/BookDemoPage'));
const LegalPage = lazy(() => import('./pages/public/LegalPage'));
const NotFoundPage = lazy(() => import('./pages/public/NotFoundPage'));
const HelpCenterPage = lazy(() => import('./pages/public/HelpCenterPage'));
const OpsHealthDashboard = lazy(() => import('./pages/settings/OpsHealthDashboard'));
const StatusPage = lazy(() => import('./pages/public/StatusPage'));
const ChangelogPage = lazy(() => import('./pages/public/ChangelogPage'));
const WebWidgetBuilder = lazy(() => import('./pages/sales/WebWidgetBuilder'));
const IntegrationMarketplace = lazy(() => import('./pages/settings/IntegrationMarketplace'));
const DeveloperPortal = lazy(() => import('./pages/public/DeveloperPortal'));
const NotificationsPage = lazy(() => import('./pages/settings/NotificationsPage'));
const WorkflowAutomation = lazy(() => import('./pages/automation/WorkflowAutomation'));
const PublicLeadForm = lazy(() => import('./pages/sales/PublicLeadForm'));
const LeadFormBuilder = lazy(() => import('./pages/sales/LeadFormBuilder'));
const LeadList = lazy(() => import('./pages/sales/LeadList'));
const AddLead = lazy(() => import('./pages/sales/AddLead'));
const LeadDetails = lazy(() => import('./pages/sales/LeadDetails'));
const LeadTracking = lazy(() => import('./pages/sales/LeadTracking'));
const DailySalesActivity = lazy(() => import('./pages/sales/DailySalesActivity'));
const ClientList = lazy(() => import('./pages/sales/ClientList'));
const AddClient = lazy(() => import('./pages/sales/AddClient'));
const ClientDetails = lazy(() => import('./pages/sales/ClientDetails'));
const SalesPipeline = lazy(() => import('./pages/sales/SalesPipeline'));
const Deals = lazy(() => import('./pages/sales/Deals'));
const DealDetails = lazy(() => import('./pages/sales/DealDetails'));
const UpdateDeal = lazy(() => import('./pages/sales/UpdateDeal'));
const SalesDocuments = lazy(() => import('./pages/sales/SalesDocuments'));
const AddProposal = lazy(() => import('./pages/sales/AddProposal'));
const ProposalDetails = lazy(() => import('./pages/sales/ProposalDetails'));
const CreateQuotation = lazy(() => import('./pages/sales/CreateQuotation'));
const QuotationDetails = lazy(() => import('./pages/sales/QuotationDetails'));
const FollowupList = lazy(() => import('./pages/sales/FollowupList'));
const AiCallingConsole = lazy(() => import('./pages/sales/AiCallingConsole'));
const LeadRoutingSettings = lazy(() => import('./pages/sales/LeadRoutingSettings'));
const PublicQuotationView = lazy(() => import('./pages/sales/PublicQuotationView'));

// Contact Management
const ContactList = lazy(() => import('./pages/contacts/ContactList'));
const AddContact = lazy(() => import('./pages/contacts/AddContact'));
const ContactDetails = lazy(() => import('./pages/contacts/ContactDetails'));

// Marketing Module
const CampaignList = lazy(() => import('./pages/marketing/CampaignList'));
const AddCampaign = lazy(() => import('./pages/marketing/AddCampaign'));
const CampaignDetails = lazy(() => import('./pages/marketing/CampaignDetails'));
const MarketingDashboard = lazy(() => import('./pages/marketing/MarketingDashboard'));
const WhatsAppMarketing = lazy(() => import('./pages/marketing/WhatsAppMarketing'));
const WhatsAppInbox = lazy(() => import('./pages/marketing/WhatsAppInbox'));
const EmailList = lazy(() => import('./pages/marketing/EmailList'));
const EmailDetails = lazy(() => import('./pages/marketing/EmailDetails'));
const SegmentList = lazy(() => import('./pages/marketing/SegmentList'));
const CreateEmail = lazy(() => import('./pages/marketing/CreateEmail'));
const AddSegment = lazy(() => import('./pages/marketing/AddSegment'));
const SegmentDetails = lazy(() => import('./pages/marketing/SegmentDetails'));
const AutomationList = lazy(() => import('./pages/marketing/AutomationList'));
const AutomationDetails = lazy(() => import('./pages/marketing/AutomationDetails'));
const AddAutomation = lazy(() => import('./pages/marketing/AddAutomation'));
const MarketingReports = lazy(() => import('./pages/marketing/MarketingReports'));

// Support Module
const TicketList = lazy(() => import('./pages/support/TicketList'));
const AddTicket = lazy(() => import('./pages/support/AddTicket'));
const TicketDetails = lazy(() => import('./pages/support/TicketDetails'));

const CalendarView = lazy(() => import('./pages/activities/CalendarView'));

// HRM
const HRMDashboard = lazy(() => import('./pages/hrm/HRMDashboard'));
const HrmWorkflowHub = lazy(() => import('./pages/hrm/HrmWorkflowHub'));
const HRMAttendance = lazy(() => import('./pages/hrm/HRMAttendance'));
const HRAnalyticsDashboard = lazy(() => import('./pages/hrm/Analytics/HRAnalyticsDashboard'));
const PolicyCenter = lazy(() => import('./pages/hrm/Policies/PolicyCenter'));
const PolicyList = lazy(() => import('./pages/hrm/Policies/PolicyList'));
const PolicyDetails = lazy(() => import('./pages/hrm/Policies/PolicyDetails'));
const EmployeePolicyView = lazy(() => import('./pages/hrm/Policies/EmployeePolicyView'));
const PolicyForm = lazy(() => import('./pages/hrm/Policies/PolicyForm'));
const SkillMatrix = lazy(() => import('./pages/hrm/Skills/SkillMatrix'));
const MySkills = lazy(() => import('./pages/hrm/Skills/MySkills'));
const AddEditSkill = lazy(() => import('./pages/hrm/Skills/AddEditSkill'));
const SkillDetails = lazy(() => import('./pages/hrm/Skills/SkillDetails'));
const EmployeeSkillProfile = lazy(() => import('./pages/hrm/Skills/EmployeeSkillProfile'));
const ExitManagement = lazy(() => import('./pages/hrm/Exit/ExitManagement'));
const SubmitResignation = lazy(() => import('./pages/hrm/Exit/SubmitResignation'));
const ExitDashboard = lazy(() => import('./pages/hrm/Exit/ExitDashboard'));
const ExitRequestDetails = lazy(() => import('./pages/hrm/Exit/ExitRequestDetails'));
const PerformanceDashboard = lazy(() => import('./pages/hrm/Performance/PerformanceDashboard'));
const SelfAssessment = lazy(() => import('./pages/hrm/Performance/SelfAssessment'));
const ManagerReview = lazy(() => import('./pages/hrm/Performance/ManagerReview'));
const GoalsList = lazy(() => import('./pages/hrm/Performance/GoalsList'));
const OnboardingDashboard = lazy(() => import('./pages/hrm/Onboarding/OnboardingDashboard'));
const OnboardingIndex = lazy(() => import('./pages/hrm/Onboarding/OnboardingIndex'));
const OnboardingTasks = lazy(() => import('./pages/hrm/Onboarding/OnboardingTasks'));
const NewHireChecklist = lazy(() => import('./pages/hrm/Onboarding/NewHireChecklist'));
const OrgChartPage = lazy(() => import('./pages/hrm/OrgChartPage'));
const AttendanceRegularizationsPage = lazy(() => import('./pages/hrm/AttendanceRegularizationsPage'));
const RecycleBinPage = lazy(() => import('./pages/settings/RecycleBinPage'));
const RolePermissionsPage = lazy(() => import('./pages/settings/RolePermissionsPage'));
const LedgerPage = lazy(() => import('./pages/finance/LedgerPage'));
const PurchaseOrdersPage = lazy(() => import('./pages/finance/PurchaseOrdersPage'));
const LandingPagesHub = lazy(() => import('./pages/marketing/LandingPagesHub'));
const PublicLandingMicrosite = lazy(() => import('./pages/public/PublicLandingMicrosite'));
const DripSequencesPage = lazy(() => import('./pages/marketing/DripSequencesPage'));
const SaasBillingHub = lazy(() => import('./pages/settings/SaasBillingHub'));
const SsoSettingsPage = lazy(() => import('./pages/settings/SsoSettingsPage'));
const CreditNotesPage = lazy(() => import('./pages/finance/CreditNotesPage'));
const RecurringInvoicesPage = lazy(() => import('./pages/finance/RecurringInvoicesPage'));
const MeetingLinksHub = lazy(() => import('./pages/sales/MeetingLinksHub'));
const PublicMeetingBooking = lazy(() => import('./pages/public/PublicMeetingBooking'));
const WarehousesPage = lazy(() => import('./pages/inventory/WarehousesPage'));
const ApprovalRulesPage = lazy(() => import('./pages/approvals/ApprovalRulesPage'));
const OmnichannelInboxPage = lazy(() => import('./pages/marketing/OmnichannelInboxPage'));
const VisualWorkflowBuilder = lazy(() => import('./pages/automation/VisualWorkflowBuilder'));
const CustomReportBuilderPage = lazy(() => import('./pages/reports/CustomReportBuilderPage'));
const CustomerSuccessHub = lazy(() => import('./pages/sales/CustomerSuccessHub'));
const PublicSurveyPage = lazy(() => import('./pages/public/PublicSurveyPage'));
const KnowledgeBaseAdmin = lazy(() => import('./pages/support/KnowledgeBaseAdmin'));
const PublicKnowledgeBase = lazy(() => import('./pages/public/PublicKnowledgeBase'));
const BankReconciliationPage = lazy(() => import('./pages/finance/BankReconciliationPage'));
const VendorPayablesPage = lazy(() => import('./pages/finance/VendorPayablesPage'));
const CommissionsHub = lazy(() => import('./pages/sales/CommissionsHub'));
const PlatformFeatureFlagsPage = lazy(() => import('./pages/settings/PlatformFeatureFlagsPage'));
const CallSummaryHub = lazy(() => import('./pages/sales/CallSummaryHub'));
const CustomFieldsPage = lazy(() => import('./pages/settings/CustomFieldsPage'));
const SavedViewsPage = lazy(() => import('./pages/settings/SavedViewsPage'));
const DataCenterPage = lazy(() => import('./pages/settings/DataCenterPage'));
const ReferralPortalPage = lazy(() => import('./pages/settings/ReferralPortalPage'));
const RoasDashboardPage = lazy(() => import('./pages/marketing/RoasDashboardPage'));
const RfqComparisonPage = lazy(() => import('./pages/finance/RfqComparisonPage'));
const DocumentVaultPage = lazy(() => import('./pages/settings/DocumentVaultPage'));
const ServiceJobsPage = lazy(() => import('./pages/operations/ServiceJobsPage'));
const LmsHubPage = lazy(() => import('./pages/hrm/LmsHubPage'));
const DeliveryChallansPage = lazy(() => import('./pages/operations/DeliveryChallansPage'));
const BillableBillingPage = lazy(() => import('./pages/finance/BillableBillingPage'));
const GstItcAndEInvoicePage = lazy(() => import('./pages/finance/GstItcAndEInvoicePage'));
const SalesPlaybooksHub = lazy(() => import('./pages/sales/SalesPlaybooksHub'));
const GrnAndVisitorsPage = lazy(() => import('./pages/operations/GrnAndVisitorsPage'));
const StatutoryAndLoansPage = lazy(() => import('./pages/hrm/StatutoryAndLoansPage'));
const EcosystemHubPage = lazy(() => import('./pages/settings/EcosystemHubPage'));
const ResellerPortalPage = lazy(() => import('./pages/settings/ResellerPortalPage'));
const PowerDialerPage = lazy(() => import('./pages/sales/PowerDialerPage'));
const SalesWorkflowHub = lazy(() => import('./pages/sales/SalesWorkflowHub'));
const VendorPortalPage = lazy(() => import('./pages/public/VendorPortalPage'));
const ExportInvoicesPage = lazy(() => import('./pages/finance/ExportInvoicesPage'));
const SocialCalendarPage = lazy(() => import('./pages/marketing/SocialCalendarPage'));
const GeoFenceAndAssetQrPage = lazy(() => import('./pages/hrm/GeoFenceAndAssetQrPage'));
const JobList = lazy(() => import('./pages/hrm/Recruitment/JobList'));
const AddJob = lazy(() => import('./pages/hrm/Recruitment/AddJob'));
const JobDetails = lazy(() => import('./pages/hrm/Recruitment/JobDetails'));
const ApplicantsList = lazy(() => import('./pages/hrm/Recruitment/ApplicantsList'));
const ApplicantDetails = lazy(() => import('./pages/hrm/Recruitment/ApplicantDetails'));
const InterviewScheduling = lazy(() => import('./pages/hrm/Recruitment/InterviewScheduling'));
const OfferList = lazy(() => import('./pages/hrm/Recruitment/OfferList'));
const OfferForm = lazy(() => import('./pages/hrm/Recruitment/OfferForm'));
const SelectApplicantForOffer = lazy(() => import('./pages/hrm/Recruitment/SelectApplicantForOffer'));
const TrainingCatalog = lazy(() => import('./pages/hrm/Training/TrainingCatalog'));
const TrainingDetails = lazy(() => import('./pages/hrm/Training/TrainingDetails'));
const HRReports = lazy(() => import('./pages/hrm/Reports/HRReports'));
const EmployeeTimeline = lazy(() => import('./pages/hrm/Lifecycle/EmployeeTimeline'));
const EmployeeDirectory = lazy(() => import('./pages/hrm/EmployeeDirectory'));

// Settings & Admin
const Settings = lazy(() => import('./pages/settings/Settings'));
const SuperAdminCashflow = lazy(() => import('./pages/settings/SuperAdminCashflow'));
const AllGoals = lazy(() => import('./pages/admin/AllGoals'));
const AllReviews = lazy(() => import('./pages/admin/AllReviews'));
const AppraisalCycles = lazy(() => import('./pages/admin/AppraisalCycles'));
const LeaveAllocation = lazy(() => import('./pages/admin/LeaveAllocation'));
const LeaveBalanceOverview = lazy(() => import('./pages/admin/LeaveBalanceOverview'));
const LeaveReports = lazy(() => import('./pages/admin/LeaveReports'));
const PublicOfferView = lazy(() => import('./pages/PublicOfferView'));

// Styles
import './styles/design-system.css';
import './styles/globals.css';
import './styles/dashboard.css';
import './styles/forms.css';
import './styles/animations.css';
import './styles/infinity-edition.css';
import './styles/responsive.css';
import './styles/workspace.css';
import './styles/dark-mode.css';

const Layout = ({ children }) => {
  const { isOpen, openSidebar } = useSidebar();
  const home = useMatch('/dashboard');
  const [slot, setSlot] = useState(null);
  return (
    <div className="dashboard-layout">
      <Sidebar shortcutSlot={home ? slot : null} />
      <div className={`main-content ${isOpen ? 'main-content-open' : 'main-content-closed'}`}>
        <Navbar />
        <Breadcrumbs />
        <StageSync />
        <PlatformBroadcastBanner />
        {home && <div ref={setSlot} />}
        <SubscriptionBanner>
          {home && <OnboardingChecklist />}
          {children}
        </SubscriptionBanner>
        <CommandPalette />
        <KeyboardShortcutsModal />
        {!isOpen && <MobileDock openSidebar={openSidebar} />}
      </div>
    </div>
  );
};

// Redirect component for /sales route
const SalesRedirect = () => {
  const { isEmployee, isAdmin, isSuperAdmin } = useAuth();

  // Basic employees go to leads, management/admins go to dashboard
  if (isEmployee && !isAdmin && !isSuperAdmin) {
    return <Navigate to="/sales/leads" replace />;
  }

  return <SalesDashboard />;
};

const AppRoutes = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <PageSkeleton boot />;
  }

  return (
    <Suspense fallback={<PageSkeleton />}>
      <ToastHost />
      <LiveEventCenter />
      <NeedHelpWidget />
      <WelcomeTourModal />
      <Routes>
        <Route path="/status" element={<StatusPage />} />
        <Route path="/changelog" element={<ChangelogPage />} />
        <Route path="/developers" element={<DeveloperPortal />} />
        <Route
          path="/settings/marketplace"
          element={
            <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
              <Layout>
                <IntegrationMarketplace />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/book-demo" element={<BookDemoPage mode="demo" />} />
        <Route path="/contact" element={<BookDemoPage mode="contact" />} />
        <Route path="/privacy" element={<LegalPage type="privacy" />} />
        <Route path="/terms" element={<LegalPage type="terms" />} />
        <Route path="/refund-policy" element={<LegalPage type="refund" />} />
        <Route path="/data-deletion" element={<LegalPage type="deletion" />} />
        <Route
          path="/help"
          element={
            <ProtectedRoute>
              <Layout>
                <HelpCenterPage />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/ops-health"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <Layout>
                <OpsHealthDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/login"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />}
      />
      <Route
        path="/signup"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Signup />}
      />
      <Route path="/accept-invite/:token" element={<AcceptInvite />} />
      <Route
        path="/forgot-password"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <ForgotPassword />}
      />
      <Route
        path="/reset-password/:resettoken"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <ResetPassword />}
      />
      {/* Public Embeddable Web Form Route (No Header / Sidebar) */}
      <Route
        path="/forms/:id"
        element={<PublicLeadForm />}
      />
      <Route
        path="/quote/:token"
        element={<PublicQuotationView />}
      />
      <Route
        path="/portal/:token"
        element={<PublicClientPortal />}
      />
      <Route
        path="/vendor-portal/:kind/:token"
        element={<VendorPortalPage />}
      />
      <Route
        path="/contract/:token"
        element={<PublicContractView />}
      />
      <Route
        path="/f/:code"
        element={<PublicFreelancerForm />}
      />
      <Route
        path="/freelancer"
        element={
          <ProtectedRoute allowedRoles={['freelancer', 'super_admin', 'admin']}>
            <FreelancerPortal />
          </ProtectedRoute>
        }
      />
      <Route
        path="/offer/:token"
        element={<PublicOfferView />}
      />
      <Route
        path="/book"
        element={<PublicBookingPortal />}
      />
      <Route
        path="/book/:vertical"
        element={<PublicBookingPortal />}
      />
      <Route path="/team-chat" element={<ProtectedRoute requiredModule="employee"><Layout><TeamChat /></Layout></ProtectedRoute>} />
      <Route path="/account/security" element={
        <ProtectedRoute><Layout><AccountSecurity /></Layout></ProtectedRoute>
      } />
      <Route
        path="/change-password"
        element={
          <ProtectedRoute>
            <Layout>
              <ChangePassword />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Layout>
              <Dashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedRoute allowedModules={['reports_analytics', 'sales', 'marketing', 'hrm', 'finance']}>
            <Layout>
              <ReportsDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/calendar"
        element={
          <ProtectedRoute>
            <Layout>
              <CalendarView />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <EmployeeDirectory />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* Specific routes must come before parameterized route */}
      <Route
        path="/employees/add"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AddEmployee />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/edit/:id"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <EditEmployee />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/attendance"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <Attendance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/my-attendance"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <MyAttendance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/my-leaves"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <MyLeaves />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/leaves"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <Leaves />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/tasks"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Tasks />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/timesheets"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Timesheets hrmMode={false} />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/daily-updates"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <DailyWorkUpdates />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/approvals"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin', 'hrm_manager', 'sales_manager', 'finance_manager', 'operations_manager']}>
            <Layout>
              <ApprovalsHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/announcements"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Announcements />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/leave-balance"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <LeaveBalance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/performance"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Performance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/payroll"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <Payroll />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/salary-slips"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <MySalarySlips />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/reimbursements"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Reimbursements />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/reports"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <EmployeeReports />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/statistics"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <EmployeeStatistics />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/import-export"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <EmployeeImportExport />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/assets"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Assets />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/:id/exit-process"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <ExitProcess />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/:id/activity-logs"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <ActivityLogs />
            </Layout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/profile"
        element={<Navigate to="/employees/me" replace />}
      />
      <Route
        path="/employees/me"
        element={
          <ProtectedRoute>
            <Layout>
              <EmployeeProfile />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/employees/projects"
        element={<Navigate to="/projects" replace />}
      />
      <Route
        path="/employees/announcements"
        element={<Navigate to="/company/announcements" replace />}
      />
      <Route
        path="/employees/:id"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <EmployeeProfile />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <FinanceDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/invoices"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <InvoiceList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/invoices/new"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <AddInvoice />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/invoices/:id"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <InvoiceDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/invoices/:id/edit"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <AddInvoice />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/expenses/new"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <AddExpense />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/expenses/:id/edit"
        element={
        <ProtectedRoute requiredModule="finance">
          <Layout>
            <AddExpense />
          </Layout>
        </ProtectedRoute>
        }
      />
      <Route
        path="/finance/expenses/:id"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <ExpenseDetail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/expenses"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <ExpenseList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/payrol"
        element={<Navigate to="/finance/payroll" replace />}
      />
      <Route
        path="/finance/payroll/generate"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <GeneratePayroll />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/payroll"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <PayrollList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/reports"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <FinanceReports />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/gst-compliance"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <GstComplianceHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/payment-recovery"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <PaymentRecoveryHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-slips"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <SalarySlipList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-slips/generate"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <GenerateSalarySlip />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-structures/new"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <SalaryStructureForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-structures/:id/edit"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <SalaryStructureForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-structures/:id"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <SalaryStructureDetail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/salary-structures"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <SalaryStructureList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/taxes"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <TaxSettings />
            </Layout>
          </ProtectedRoute>
        }
      />

      {/* Payment Management Routes */}
      <Route
        path="/finance/payments"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <Payments />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/payments/new"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <RecordPayment />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/payments/:id"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <PaymentDetails />
            </Layout>
          </ProtectedRoute>
        }
      />

      {/* Inventory Routes */}
      <Route
        path="/inventory/products"
        element={
          <ProtectedRoute requiredModule="inventory">
            <Layout>
              <ProductList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/inventory/products/new"
        element={
          <ProtectedRoute requiredModule="inventory">
            <Layout>
              <AddProduct />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/inventory/products/:id/edit"
        element={
          <ProtectedRoute requiredModule="inventory">
            <Layout>
              <AddProduct />
            </Layout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/projects"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Projects />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/projects/:id"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <Projects />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/admissions"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteAdmissions />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/courses"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteCourses />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/followups"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteFollowups />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/students"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteStudents />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/students/:id"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteStudentDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/fees"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteFees />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/attendance"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteAttendance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/institute/reports"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="institute">
            <Layout>
              <InstituteReports />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/real-estate"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="real-estate">
            <Layout>
              <RealEstateDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/real-estate/inventory-matrix"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="real-estate">
            <Layout>
              <RealEstateMatrix />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/real-estate/properties/:id"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="real-estate">
            <Layout>
              <RealEstatePropertyDetail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/real-estate/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="real-estate">
            <Layout>
              <RealEstateDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/construction"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="construction">
            <Layout>
              <ConstructionDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/construction/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="construction">
            <Layout>
              <ConstructionDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/healthcare"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="healthcare">
            <Layout>
              <HealthcareDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/healthcare/clinic-queue"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="healthcare">
            <Layout>
              <ClinicQueueHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/healthcare/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="healthcare">
            <Layout>
              <HealthcareDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/automotive"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="automotive">
            <Layout>
              <AutomotiveDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/automotive/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="automotive">
            <Layout>
              <AutomotiveDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/travel"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="travel">
            <Layout>
              <TravelDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/travel/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="travel">
            <Layout>
              <TravelDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manufacturing"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="manufacturing">
            <Layout>
              <ManufacturingDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manufacturing/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="manufacturing">
            <Layout>
              <ManufacturingDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/restaurant"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="restaurant">
            <Layout>
              <RestaurantDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/restaurant/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="restaurant">
            <Layout>
              <RestaurantDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/salon"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="salon">
            <Layout>
              <SalonDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/salon/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="salon">
            <Layout>
              <SalonDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/retail"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="retail">
            <Layout>
              <RetailDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/retail/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="retail">
            <Layout>
              <RetailDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/gym"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="gym">
            <Layout>
              <GymDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/gym/:section"
        element={
          <ProtectedRoute requiredModule="sales" requiredSuite="gym">
            <Layout>
              <GymDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/industry-hub"
        element={
          <ProtectedRoute requiredModule="sales" allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <IndustryHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/industry/automation"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager']}>
            <Layout>
              <IndustryAutomationHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/subscription"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <MySubscription />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/branding"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <BrandingSettings />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/security"
        element={
          <ProtectedRoute>
            <Layout>
              <SecurityCenter />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/setup-wizard"
        element={
          <ProtectedRoute>
            <Layout>
              <SetupWizard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/integrations"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <IntegrationsSettings />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/audit-logs"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager']}>
            <Layout>
              <AuditLogViewer />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/recycle-bin"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager', 'hrm_admin', 'hrm_manager']}>
            <Layout>
              <RecycleBinPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/role-permissions"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <RolePermissionsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/org-chart"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OrgChartPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/attendance/regularizations"
        element={
          <ProtectedRoute requiredModule="employee">
            <Layout>
              <AttendanceRegularizationsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/ledger"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <LedgerPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/purchase-orders"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <PurchaseOrdersPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/landing-pages"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <LandingPagesHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/sequences"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <DripSequencesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route path="/p/:slug" element={<PublicLandingMicrosite />} />
      <Route path="/meet/:slug" element={<PublicMeetingBooking />} />
      <Route path="/feedback/:token" element={<PublicSurveyPage />} />
      <Route path="/kb" element={<PublicKnowledgeBase />} />
      <Route
        path="/sales/customer-success"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager', 'support_manager', 'accountant', 'finance_manager']}>
            <Layout>
              <CustomerSuccessHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/support/knowledge-base"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'support_manager', 'hrm_admin']}>
            <Layout>
              <KnowledgeBaseAdmin />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/bank-reconciliation"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <BankReconciliationPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/vendor-payables"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <VendorPayablesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/commissions"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager', 'finance_manager']}>
            <Layout>
              <CommissionsHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/super-admin/feature-flags"
        element={
          <ProtectedRoute allowedRoles={['super_admin']}>
            <Layout>
              <PlatformFeatureFlagsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/call-summary"
        element={
          <ProtectedRoute allowedModules={['sales', 'marketing', 'support']}>
            <Layout>
              <CallSummaryHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/custom-fields"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <CustomFieldsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/saved-views"
        element={
          <ProtectedRoute>
            <Layout>
              <SavedViewsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/data-center"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <DataCenterPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/referrals"
        element={
          <ProtectedRoute>
            <Layout>
              <ReferralPortalPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/roas"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <RoasDashboardPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/rfq"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <RfqComparisonPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/document-vault"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'finance_manager', 'hrm_admin', 'operations_manager']}>
            <Layout>
              <DocumentVaultPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/operations/service-jobs"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'operations_manager', 'sales_manager', 'employee', 'sales_employee']}>
            <Layout>
              <ServiceJobsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/lms"
        element={
          <ProtectedRoute>
            <Layout>
              <LmsHubPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/operations/delivery-challans"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'operations_manager', 'finance_manager', 'sales_manager']}>
            <Layout>
              <DeliveryChallansPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/billable-billing"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <BillableBillingPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/gst-itc"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <GstItcAndEInvoicePage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/playbooks"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <SalesPlaybooksHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/operations/grn-visitors"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'operations_manager', 'hrm_admin', 'finance_manager']}>
            <Layout>
              <GrnAndVisitorsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/statutory-loans"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin', 'accountant', 'finance_manager']}>
            <Layout>
              <StatutoryAndLoansPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/outbound-webhooks"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager']}>
            <Layout>
              <EcosystemHubPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/reseller"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <ResellerPortalPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/power-dialer"
        element={
          <ProtectedRoute>
            <Layout>
              <PowerDialerPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/workflow"
        element={
          <ProtectedRoute>
            <Layout>
              <SalesWorkflowHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/workflow"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HrmWorkflowHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/export-invoices"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <ExportInvoicesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/social-calendar"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <SocialCalendarPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/geofence-assets"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin', 'operations_manager']}>
            <Layout>
              <GeoFenceAndAssetQrPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/saas-billing"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <SaasBillingHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings/sso"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <SsoSettingsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/credit-notes"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <CreditNotesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/recurring-invoices"
        element={
          <ProtectedRoute requiredModule="finance">
            <Layout>
              <RecurringInvoicesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/meeting-links"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <MeetingLinksHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/inventory/warehouses"
        element={
          <ProtectedRoute requiredModule="inventory">
            <Layout>
              <WarehousesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/approvals/rules"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin', 'finance_manager']}>
            <Layout>
              <ApprovalRulesPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/omnichannel"
        element={
          <ProtectedRoute allowedModules={['marketing', 'sales', 'support']}>
            <Layout>
              <OmnichannelInboxPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/automation/builder"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <VisualWorkflowBuilder />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/reports/builder"
        element={
          <ProtectedRoute requiredModule="reports_analytics">
            <Layout>
              <CustomReportBuilderPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/activity-logs"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'sales_manager']}>
            <Layout>
              <AuditLogViewer />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <Layout>
              <NotificationsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/performance/goals/new"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <AllGoals />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance/quotes"
        element={<Navigate to="/sales/proposals?tab=quotations" replace />}
      />
      <Route
        path="/finance/quotes/new"
        element={<Navigate to="/sales/quotations/new" replace />}
      />
      <Route
        path="/automation/workflows"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <WorkflowAutomation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/branches"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin']}>
            <Layout>
              <BranchHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/form-builder"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <LeadFormBuilder />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <SalesRedirect />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/planner"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout><SalesPlanner /></Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/leads"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <LeadList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/leads/new"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddLead />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/leads/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <LeadDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/leads/:id/edit"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddLead />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/leads/tracking"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <LeadTracking />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/clients"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ClientList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/renewals"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <RenewalsCenter />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/contracts"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ContractsPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/partners"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <PartnersPage />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/freelancers"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <FreelancersHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/field-visits"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <FieldVisitsHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/targets"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <SalesTargetsHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/ai-copilot"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AiCopilotHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/web-widget"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <WebWidgetBuilder />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/industry/pos"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <PosBillingHub />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/clients/new"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddClient />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/clients/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ClientDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/clients/:id/edit"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddClient />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/pipeline"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <SalesPipeline />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/deals"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <Deals />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/deals/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <DealDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/deals/:id/update"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <UpdateDeal />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/proposals"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <SalesDocuments />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/quotations/new"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <CreateQuotation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/quotations/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <QuotationDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/quotations/:id/edit"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <CreateQuotation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/proposals/new"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddProposal />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/proposals/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ProposalDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/proposals/:id/edit"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddProposal />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/followups"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <FollowupList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/daily-activity"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <DailySalesActivity />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/ai-calling"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AiCallingConsole />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/routing"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <LeadRoutingSettings />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/sales/whatsapp-inbox"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <WhatsAppInbox />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HRMDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/analytics"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HRAnalyticsDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Recruitment Routes */}
      <Route
        path="/hrm/recruitment/jobs"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <JobList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/jobs/new"
        element={
          <ProtectedRoute requiredModule="hrm" allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AddJob />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/jobs/:id/edit"
        element={
          <ProtectedRoute requiredModule="hrm" allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AddJob />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/jobs/:id"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <JobDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/applicants"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <ApplicantsList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/applicants/:id"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <ApplicantDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/applicants/:id/schedule-interview"
        element={
          <ProtectedRoute requiredModule="hrm" allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <InterviewScheduling />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/offers"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OfferList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/offers/new"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <SelectApplicantForOffer />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/offers/:offerId/edit"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OfferForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/recruitment/applicants/:applicationId/create-offer"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OfferForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Onboarding Routes */}
      <Route
        path="/hrm/onboarding"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OnboardingIndex />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/onboarding/:employeeId/tasks"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OnboardingTasks />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/onboarding/:employeeId/checklist"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <NewHireChecklist />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/onboarding/:employeeId/dashboard"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <OnboardingDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Performance Routes */}
      <Route
        path="/hrm/performance/goals"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <GoalsList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/performance"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <PerformanceDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/performance/reviews/:id/self"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <SelfAssessment />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/performance/reviews/:id/manager"
        element={
          <ProtectedRoute requiredModule="hrm" allowedRoles={['super_admin', 'admin', 'hrm_admin', 'hrm_manager']}>
            <Layout>
              <ManagerReview />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Training Routes */}
      <Route
        path="/hrm/training"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <TrainingCatalog />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/training/:id"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <TrainingDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Skills Routes */}
      <Route
        path="/hrm/skills/my"
        element={
          <ProtectedRoute>
            <Layout>
              <MySkills />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/skills/:id"
        element={
          <ProtectedRoute>
            <Layout>
              <SkillDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/skills/add"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <AddEditSkill />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/skills/employee/:employeeId"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <EmployeeSkillProfile />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/skills"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <SkillMatrix />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/exit"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <ExitManagement />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/exit/:id"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <ExitRequestDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Reports Routes */}
      <Route
        path="/hrm/reports"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HRReports />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* HRM - Lifecycle & Directory Routes */}
      <Route
        path="/hrm/lifecycle/employee/:employeeId/timeline"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <EmployeeTimeline />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/timesheets"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <Timesheets hrmMode={true} />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/directory"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <EmployeeDirectory />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* Admin Routes */}
      <Route
        path="/admin/leave-allocation"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <LeaveAllocation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/leave-balance-overview"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <LeaveBalanceOverview />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/leave-reports"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <LeaveReports />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/all-goals"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AllGoals />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/all-reviews"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AllReviews />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/appraisal-cycles"
        element={
          <ProtectedRoute allowedRoles={['super_admin', 'admin', 'hrm_admin']}>
            <Layout>
              <AppraisalCycles />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute requiredRole="super_admin">
            <Layout>
              <Settings />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/super-admin/cashflow"
        element={
          <ProtectedRoute requiredRole="super_admin">
            <Layout>
              <SuperAdminCashflow />
            </Layout>
          </ProtectedRoute>
        }
      />
      {/* Contact Management Routes */}
      <Route
        path="/contacts"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ContactList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/contacts/new"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddContact />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/contacts/edit/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <AddContact />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/contacts/:id"
        element={
          <ProtectedRoute requiredModule="sales">
            <Layout>
              <ContactDetails />
            </Layout>
          </ProtectedRoute>
        }
      />

      {/* Marketing Routes */}
      <Route
        path="/marketing"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <MarketingDashboard />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/campaigns"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <CampaignList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/whatsapp"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <WhatsAppMarketing />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/whatsapp-inbox"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <WhatsAppInbox />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/campaigns/new"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddCampaign />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/campaigns/edit/:id"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddCampaign />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/campaigns/:id"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <CampaignDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/emails"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <EmailList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/segments"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <SegmentList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/segments/new"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddSegment />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/segments/:id"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <SegmentDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/segments/:id/edit"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddSegment />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/automations"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AutomationList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/automations/new"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddAutomation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/automations/:id"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AutomationDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/automations/:id/edit"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <AddAutomation />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/emails/new"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <CreateEmail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/emails/:id"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <EmailDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/emails/:id/edit"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <CreateEmail />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/marketing/reports"
        element={
          <ProtectedRoute requiredModule="marketing">
            <Layout>
              <MarketingReports />
            </Layout>
          </ProtectedRoute>
        }
      />

      {/* Support Routes */}
      <Route
        path="/support"
        element={<Navigate to="/support/tickets" replace />}
      />
      <Route
        path="/support/tickets"
        element={
          <ProtectedRoute requiredModule="support">
            <Layout>
              <TicketList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/support/tickets/new"
        element={
          <ProtectedRoute requiredModule="support">
            <Layout>
              <AddTicket />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/support/tickets/:id"
        element={
          <ProtectedRoute requiredModule="support">
            <Layout>
              <TicketDetails />
            </Layout>
          </ProtectedRoute>
        }
      />



      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LandingPage />} />


      {/* HRM - Policies Routes */}
      <Route
        path="/hrm/policies/create"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <PolicyForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/policies/:id"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <PolicyDetails />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/policies/:id/edit"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <PolicyForm />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/policies/my"
        element={
          <ProtectedRoute>
            <Layout>
              <EmployeePolicyView />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/policies"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <PolicyList />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/attendance"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HRMAttendance />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/hrm/leaves"
        element={
          <ProtectedRoute requiredModule="hrm">
            <Layout>
              <HRMLeaves />
            </Layout>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
};

function App() {
  return (
    <AuthProvider>
      <SidebarProvider>
        <Router>
          <QuickActionsProvider>
            <IndustrySuiteProvider>
              <BrandingProvider>
                <ErrorBoundary>
                  <AppRoutes />
                </ErrorBoundary>
                {(import.meta.env.DEV || import.meta.env.VITE_SHOW_TESTING_NOTICE === 'true') && <TestingNotice />}
              </BrandingProvider>
            </IndustrySuiteProvider>
          </QuickActionsProvider>
        </Router>
      </SidebarProvider>
    </AuthProvider>
  );
}

export default App;
