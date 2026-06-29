import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { authApi } from "@/api/auth";
import { Shield, Eye, EyeOff, AlertCircle } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [registration, setRegistration] = useState({
    employee_id: "",
    name: "",
    email: "",
    phone: "",
    designation: "",
    division: "AUDIT",
    wing: "",
    password: "",
  });

  const getErrorMessage = (err: any) => {
    const detail = err.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (detail?.message) return detail.message;
    return err.message || "Network error. Please try again.";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await authApi.login({ employee_id: employeeId, password });
      login(data);
    } catch (err: any) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await authApi.register({
        ...registration,
        email: registration.email || null,
        phone: registration.phone || null,
        designation: registration.designation || null,
        wing: registration.wing || null,
      });
      setSuccess("Registration submitted for approval.");
      setMode("login");
    } catch (err: any) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const updateRegistration = (field: string, value: string) => {
    setRegistration((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="flex h-screen">
      {/* Left - Video Background */}
      <div className="hidden lg:block lg:w-1/2 relative overflow-hidden bg-zinc-900">
        <video
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        >
          <source src="/videos/clinical-glass-loop.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#f4f4f5]/80" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center px-8">
            <div className="w-16 h-16 rounded-2xl bg-teal-500/20 backdrop-blur-sm flex items-center justify-center mx-auto mb-6 border border-teal-400/30">
              <Shield size={32} className="text-teal-300" />
            </div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-3 tracking-tight">ICCD WorkDesk</h1>
            <p className="text-slate-700 dark:text-slate-300 text-sm max-w-xs mx-auto">
              Personal workflow lab for internal-control style task management
            </p>
            <div className="mt-8 flex items-center justify-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span>Personal Demo Project</span>
              <span className="w-1 h-1 rounded-sm bg-white0" />
              <span>Authorized Use Only</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right - Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-[#f4f4f5]">
        <div className="w-full max-w-sm">
          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="w-12 h-12 rounded-sm bg-teal-600 flex items-center justify-center mx-auto mb-4">
              <Shield size={24} className="text-slate-900 dark:text-slate-100" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">ICCD WorkDesk</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Personal Demo Project</p>
          </div>

          <div className="glass-panel rounded-sm p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {mode === "login" ? "Sign In" : "Request Access"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {mode === "login" ? "Enter your Employee ID and password" : "Submit your employee details for approval"}
              </p>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2 p-3 rounded-sm bg-red-50 text-red-700 text-xs">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="mb-4 flex items-start gap-2 p-3 rounded-sm bg-emerald-50 text-emerald-700 text-xs">
                <Shield size={14} className="shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}

            {mode === "login" ? <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Employee ID
                </label>
                <input
                  type="text"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="e.g. ADMIN-001"
                  className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 transition-all font-mono-data"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-10 px-3 pr-10 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400 hover:text-slate-600 dark:text-slate-400"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-sm animate-spin" />
                ) : (
                  "Sign In"
                )}
              </button>
            </form> : <form onSubmit={handleRegister} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={registration.employee_id}
                  onChange={(e) => updateRegistration("employee_id", e.target.value)}
                  placeholder="Employee ID"
                  className="h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 font-mono-data"
                  required
                />
                <select
                  value={registration.division}
                  onChange={(e) => updateRegistration("division", e.target.value)}
                  className="h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                >
                  <option value="AUDIT">Audit</option>
                  <option value="COMPLIANCE">Compliance</option>
                  <option value="MONITORING">Monitoring</option>
                  <option value="ICCD">ICCD</option>
                </select>
              </div>
              <input
                type="text"
                value={registration.name}
                onChange={(e) => updateRegistration("name", e.target.value)}
                placeholder="Full name"
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                required
              />
              <input
                type="text"
                value={registration.designation}
                onChange={(e) => updateRegistration("designation", e.target.value)}
                placeholder="Designation"
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  value={registration.email}
                  onChange={(e) => updateRegistration("email", e.target.value)}
                  placeholder="Email"
                  className="h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                />
                <input
                  type="text"
                  value={registration.phone}
                  onChange={(e) => updateRegistration("phone", e.target.value)}
                  placeholder="Phone"
                  className="h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                />
              </div>
              <input
                type="text"
                value={registration.wing}
                onChange={(e) => updateRegistration("wing", e.target.value)}
                placeholder="Wing"
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
              />
              <input
                type="password"
                value={registration.password}
                onChange={(e) => updateRegistration("password", e.target.value)}
                placeholder="Password"
                className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Submitting..." : "Submit Request"}
              </button>
            </form>}

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}
                className="w-full text-xs text-slate-700 dark:text-slate-300 hover:text-teal-300 font-medium"
              >
                {mode === "login" ? "Request a new account" : "Back to sign in"}
              </button>
            </div>
          </div>

          <p className="text-[10px] text-slate-600 dark:text-slate-400 text-center mt-6">
            Internal Use Only. Unauthorized access is prohibited.
          </p>
        </div>
      </div>
    </div>
  );
}
