import { useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tasksApi } from "@/api/tasks";
import { usersApi } from "@/api/users";
import {
  ClipboardList,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Landmark,
  ShieldCheck,
  Search,
  Users,
  UserCheck,
  CalendarDays,
  FileText,
  Gauge,
  MapPin,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);

const DIVISIONS = [
  { value: "AUDIT", label: "Audit", description: "Audit, investigation, and team-based audit work", icon: Landmark },
  { value: "COMPLIANCE", label: "Compliance", description: "Regulatory circulars, responses, and follow-up", icon: ShieldCheck },
  { value: "MONITORING", label: "Monitoring", description: "Monitoring assignments and review tracking", icon: Gauge },
] as const;

const TASK_TYPES: Record<string, Array<{ value: string; label: string; description: string }>> = {
  AUDIT: [
    { value: "GENERAL", label: "General Audit", description: "A single-assignee audit task" },
    { value: "TEAM_BASED", label: "Team-Based Audit", description: "A leader plus team members" },
    { value: "INVESTIGATION", label: "Investigation", description: "Special investigation work" },
  ],
  COMPLIANCE: [
    { value: "COMPLIANCE", label: "Compliance", description: "Compliance tracking and response" },
  ],
  MONITORING: [
    { value: "MONITORING", label: "Monitoring", description: "Monitoring and observation work" },
  ],
};

const WINGS_BY_DIVISION: Record<string, string[]> = {
  AUDIT: [
    "Risk-Based Internal Audit (RBIA) Wing",
    "Online Monitoring and FX Audit Wing",
    "Special Investigation Wing",
    "IT Audit Wing",
    "Risk-Based Monitoring Wing",
  ],
  COMPLIANCE: [
    "RBIA Compliance",
    "External and Regulatory Compliance",
    "IT Audit Compliance",
  ],
  MONITORING: ["Monitoring"],
};

const PRIORITIES = [
  { value: "LOW", label: "Low", description: "Routine work", tone: "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300" },
  { value: "NORMAL", label: "Normal", description: "Standard priority", tone: "border-blue-100 bg-blue-50 text-blue-700" },
  { value: "HIGH", label: "High", description: "Needs attention", tone: "border-amber-100 bg-amber-50 text-amber-700" },
  { value: "URGENT", label: "Urgent", description: "Time-sensitive", tone: "border-red-100 bg-red-50 text-red-700" },
] as const;

const ASSIGNMENT_MODES = [
  {
    value: "SINGLE",
    label: "One Employee",
    description: "Use when one person owns and completes the task",
    icon: UserCheck,
  },
  {
    value: "TEAM",
    label: "Multiple Employees",
    description: "Use when a leader and team members work together",
    icon: Users,
  },
] as const;

const BRANCH_OPTIONS = [
  "North Demo Branch",
  "South Demo Branch",
  "East Demo Branch",
  "West Demo Branch",
  "Central Demo Branch",
  "Digital Demo Branch",
  "Metro Demo Branch",
  "Sample Corporate Office",
  "Sample Operations Unit",
  "Sample Retail Unit",
  "Sample Treasury Unit",
  "Sample Service Center",
  "Sample Remote Office",
  "Sample Contact Center",
  "Sample Support Unit",
  "Sample Data Center",
];

type Employee = {
  id: number;
  name: string;
  employeeId?: string;
  employee_id?: string;
  designation?: string | null;
  role?: string;
  division?: string;
  wing?: string | null;
};

function FieldLabel({ children, required = false }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
      {children} {required && <span className="text-red-500">*</span>}
    </label>
  );
}

function StepHeader({ icon: Icon, label, title }: { icon: React.ElementType; label: string; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-sm bg-slate-100 dark:bg-slate-800 text-teal-300 flex items-center justify-center">
        <Icon size={18} />
      </div>
      <div>
        <p className="text-xs font-semibold text-teal-300 uppercase tracking-wider">{label}</p>
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h2>
      </div>
    </div>
  );
}

function ChoiceGrid({
  options,
  value,
  onChange,
  columns = "sm:grid-cols-3",
}: {
  options: Array<{ value: string; label: string; description: string; icon?: React.ElementType; tone?: string }>;
  value: string;
  onChange: (value: string) => void;
  columns?: string;
}) {
  return (
    <div className={`grid grid-cols-1 ${columns} gap-3`}>
      {options.map((option) => {
        const active = value === option.value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`min-h-24 text-left rounded-sm border p-4 transition-all ${
              active
                ? "border-teal-500 bg-slate-100 dark:bg-slate-800 shadow-sm ring-2 ring-teal-500/10"
                : `${option.tone || "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"} hover:border-teal-200 hover:bg-slate-100 dark:hover:bg-slate-800`
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {Icon && <Icon size={18} className={active ? "text-teal-300" : "text-slate-500 dark:text-slate-400"} />}
                <span className="text-base font-bold text-slate-900 dark:text-slate-100">{option.label}</span>
              </div>
              {active && <CheckCircle2 size={18} className="text-slate-700 dark:text-slate-300 shrink-0" />}
            </div>
            <p className="mt-2 text-sm leading-5 text-slate-500 dark:text-slate-400">{option.description}</p>
          </button>
        );
      })}
    </div>
  );
}

function EmployeeCard({
  employee,
  selected,
  onClick,
  compact = false,
}: {
  employee: Employee;
  selected: boolean;
  onClick: () => void;
  compact?: boolean;
}) {
  const employeeId = employee.employeeId || employee.employee_id;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-sm border p-3 transition-all ${
        selected
          ? "border-teal-500 bg-slate-100 dark:bg-slate-800 ring-2 ring-teal-500/10"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`rounded-sm bg-teal-100 text-teal-800 flex items-center justify-center font-bold shrink-0 ${compact ? "w-8 h-8 text-xs" : "w-10 h-10 text-sm"}`}>
          {employee.name?.charAt(0) || "U"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-5 line-clamp-2">{employee.name}</p>
            {selected && <CheckCircle2 size={16} className="text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" />}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{employee.designation || "Employee"}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-mono-data">{employeeId}</span>
            {employee.wing && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">{employee.wing}</span>}
          </div>
        </div>
      </div>
    </button>
  );
}

export default function CreateTask() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    title: "",
    description: "",
    division: "AUDIT" as string,
    wing: "Risk-Based Internal Audit (RBIA) Wing" as string,
    isCrossWing: false,
    taskType: "GENERAL" as string,
    priority: "NORMAL" as string,
    receivedFrom: "",
    receivedDate: "",
    assignmentDate: today,
    startDate: today,
    deadline: "",
    assignedToId: "",
    branchEntity: "",
    referenceNo: "",
    daysForFieldwork: "",
    daysForReport: "",
    daysForReview: "",
    regulatoryBody: "",
    monitoringAuthority: "",
    subjectOfCompliance: "",
    entityMonitored: "",
    assignmentMode: "SINGLE" as "SINGLE" | "TEAM",
    teamLeaderId: "",
    teamMemberIds: [] as string[],
  });
  const [error, setError] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [teamSearch, setTeamSearch] = useState("");
  const [branchSearch, setBranchSearch] = useState("");

  const { data: employees, isLoading: employeesLoading, isError: employeesError } = useQuery({
    queryKey: ['users', 'list', { division: form.division, wing: form.isCrossWing ? undefined : form.wing, limit: 200 }],
    queryFn: () => usersApi.listUsers({ division: form.division, wing: form.isCrossWing ? undefined : form.wing, limit: 200 }),
    enabled: !!form.division
  });

  const employeeList: Employee[] = employees?.users || [];
  const availableTaskTypes = TASK_TYPES[form.division] || TASK_TYPES.AUDIT;
  const isTeamMode = form.assignmentMode === "TEAM" || form.taskType === "TEAM_BASED";
  const selectedAssignee = employeeList.find((employee) => String(employee.id) === form.assignedToId);
  const selectedLeader = employeeList.find((employee) => String(employee.id) === form.teamLeaderId);
  const selectedTeamMembers = employeeList.filter((employee) => form.teamMemberIds.includes(String(employee.id)));

  const filteredAssignees = useMemo(() => {
    const term = employeeSearch.trim().toLowerCase();
    if (!term) return employeeList;
    return employeeList.filter((employee) => {
      const employeeId = employee.employeeId || employee.employee_id || "";
      return `${employee.name} ${employee.designation || ""} ${employeeId} ${employee.wing || ""}`.toLowerCase().includes(term);
    });
  }, [employeeList, employeeSearch]);

  const filteredTeamMembers = useMemo(() => {
    const term = teamSearch.trim().toLowerCase();
    if (!term) return employeeList;
    return employeeList.filter((employee) => {
      const employeeId = employee.employeeId || employee.employee_id || "";
      return `${employee.name} ${employee.designation || ""} ${employeeId} ${employee.wing || ""}`.toLowerCase().includes(term);
    });
  }, [employeeList, teamSearch]);

  const selectedBranches = useMemo(
    () => form.branchEntity.split(",").map((branch) => branch.trim()).filter(Boolean),
    [form.branchEntity]
  );

  const filteredBranches = useMemo(() => {
    const term = branchSearch.trim().toLowerCase();
    if (!term) return BRANCH_OPTIONS;
    return BRANCH_OPTIONS.filter((branch) => branch.toLowerCase().includes(term));
  }, [branchSearch]);

  const toggleBranch = (branch: string) => {
    const next = selectedBranches.includes(branch)
      ? selectedBranches.filter((item) => item !== branch)
      : [...selectedBranches, branch];
    setForm({ ...form, branchEntity: next.join(", ") });
  };

  const createMutation = useMutation({
    mutationFn: tasksApi.createTask,
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/tasks/${data.id || ''}`);
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      setError(detail?.message || (typeof detail === "string" ? detail : err.message) || "Task creation failed");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  });

  const setDivision = (division: string) => {
    setForm({
      ...form,
      division,
      wing: WINGS_BY_DIVISION[division]?.[0] || "",
      isCrossWing: false,
      taskType: TASK_TYPES[division]?.[0]?.value || "GENERAL",
      assignmentMode: "SINGLE",
      assignedToId: "",
      teamLeaderId: "",
      teamMemberIds: [],
      branchEntity: "",
      referenceNo: "",
      regulatoryBody: "",
      monitoringAuthority: "",
      subjectOfCompliance: "",
      entityMonitored: "",
    });
    setEmployeeSearch("");
    setTeamSearch("");
  };

  const setAssignmentMode = (assignmentMode: "SINGLE" | "TEAM") => {
    if (form.taskType === "TEAM_BASED" && assignmentMode === "SINGLE") return;
    if (assignmentMode === "SINGLE") {
      setForm({
        ...form,
        assignmentMode,
        teamLeaderId: "",
        teamMemberIds: [],
      });
      return;
    }

    const seededLeaderId = form.teamLeaderId || form.assignedToId;
    setForm({
      ...form,
      assignmentMode,
      teamLeaderId: seededLeaderId,
      assignedToId: seededLeaderId,
      teamMemberIds: seededLeaderId ? Array.from(new Set([...form.teamMemberIds, seededLeaderId])) : form.teamMemberIds,
    });
  };

  const setTeamLeader = (id: string) => {
    setError("");
    if (!form.teamMemberIds.includes(id) && form.teamMemberIds.length >= 5) {
      setError("A team task can include up to 5 employees including the team leader.");
      return;
    }
    setForm({
      ...form,
      assignmentMode: "TEAM",
      assignedToId: id,
      teamLeaderId: id,
      teamMemberIds: Array.from(new Set([...form.teamMemberIds, id])),
    });
  };

  const toggleTeamMember = (id: string) => {
    setError("");
    const isSelected = form.teamMemberIds.includes(id);
    if (!isSelected && form.teamMemberIds.length >= 5) {
      setError("A team task can include up to 5 employees including the team leader.");
      return;
    }
    const next = isSelected
      ? form.teamMemberIds.filter((memberId) => memberId !== id)
      : [...form.teamMemberIds, id];
    const removedLeader = form.teamLeaderId === id && isSelected;
    setForm({
      ...form,
      assignmentMode: "TEAM",
      teamMemberIds: next,
      teamLeaderId: removedLeader ? "" : form.teamLeaderId,
      assignedToId: removedLeader ? "" : form.assignedToId,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!form.title.trim()) { setError("Task name is required"); return; }
    if (!form.description.trim()) { setError("Description is required"); return; }
    if (!form.deadline) { setError("Deadline is required"); return; }
    if (isTeamMode) {
      const teamMemberIds = Array.from(new Set(form.teamMemberIds));
      const otherMembers = teamMemberIds.filter((id) => id !== form.teamLeaderId);
      if (!form.teamLeaderId || otherMembers.length === 0) {
        setError("Multiple employee tasks require a team leader and at least one other team member.");
        return;
      }
    } else if (!form.assignedToId) {
      setError("Please choose an assignee");
      return;
    }

    const finalTeamMemberIds = isTeamMode
      ? Array.from(new Set([form.teamLeaderId, ...form.teamMemberIds].filter(Boolean)))
      : [];
    const finalAssigneeId = isTeamMode ? form.teamLeaderId : form.assignedToId;

    createMutation.mutate({
      title: form.title,
      description: form.description,
      division: form.division as any,
      wing: form.wing || undefined,
      isCrossWing: form.isCrossWing,
      taskType: form.taskType as any,
      priority: form.priority as any,
      receivedFrom: form.receivedFrom || undefined,
      receivedDate: form.receivedDate || undefined,
      assignmentDate: form.assignmentDate || undefined,
      startDate: form.startDate || undefined,
      deadline: form.deadline || undefined,
      assignedToId: parseInt(finalAssigneeId),
      branch_entity: form.branchEntity || undefined,
      reference_no: form.referenceNo || undefined,
      days_for_fieldwork: form.daysForFieldwork ? parseInt(form.daysForFieldwork) : undefined,
      days_for_report: form.daysForReport ? parseInt(form.daysForReport) : undefined,
      days_for_review: form.daysForReview ? parseInt(form.daysForReview) : undefined,
      regulatory_body: form.regulatoryBody || undefined,
      monitoring_authority: form.monitoringAuthority || undefined,
      subject_of_compliance: form.subjectOfCompliance || undefined,
      entity_monitored: form.entityMonitored || undefined,
      isTeamTask: isTeamMode,
      teamLeaderId: isTeamMode ? parseInt(form.teamLeaderId) : undefined,
      teamMemberIds: finalTeamMemberIds.map((id) => parseInt(id)),
    });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <Link to="/tasks" className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:text-slate-300 transition-colors">
        <ArrowLeft size={16} /> Back to Tasks
      </Link>

      <div className="minimal-card overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-sm bg-slate-100 dark:bg-slate-800">
              <ClipboardList size={22} className="text-slate-700 dark:text-slate-300" />
            </div>
            <div>
              <h1 className="page-title">Create New Task</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">Choose visible options, fill the required fields, then create the task.</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-5 flex items-start gap-3 p-4 rounded-sm bg-red-50 text-red-700 text-sm border border-red-100">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-8">
          <section className="space-y-4">
            <StepHeader icon={Landmark} label="Step 1" title="Choose the Work Area" />
            <div>
              <FieldLabel required>Division</FieldLabel>
              <ChoiceGrid
                options={DIVISIONS as any}
                value={form.division}
                onChange={setDivision}
              />
            </div>

            <div>
              <FieldLabel required>Wing / Department</FieldLabel>
              <ChoiceGrid
                options={(WINGS_BY_DIVISION[form.division] || []).map((wing) => ({
                  value: wing,
                  label: wing.replace("Risk-Based Internal Audit (RBIA) Wing", "RBIA Wing"),
                  description: "Only employees from this wing will be shown below",
                }))}
                value={form.wing}
                onChange={(wing) => setForm({ ...form, wing, assignmentMode: form.taskType === "TEAM_BASED" ? "TEAM" : "SINGLE", assignedToId: "", teamLeaderId: "", teamMemberIds: [] })}
                columns="sm:grid-cols-2 lg:grid-cols-3"
              />
            </div>

            {form.division === "AUDIT" && form.taskType !== "GENERAL" && (
              <div>
                <FieldLabel>Wing Participation</FieldLabel>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, isCrossWing: false, assignedToId: "", teamLeaderId: "", teamMemberIds: [] })}
                    className={`text-left rounded-sm border p-4 transition-colors ${!form.isCrossWing ? "border-teal-500 bg-teal-50 ring-2 ring-teal-500/10" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-200"}`}
                  >
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100">Single Wing</p>
                    <p className="mt-1 text-sm text-slate-500">Only employees from the selected wing are shown and allowed.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, isCrossWing: true, assignedToId: "", teamLeaderId: "", teamMemberIds: [] })}
                    className={`text-left rounded-sm border p-4 transition-colors ${form.isCrossWing ? "border-teal-500 bg-teal-50 ring-2 ring-teal-500/10" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-200"}`}
                  >
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100">Cross-Wing Audit</p>
                    <p className="mt-1 text-sm text-slate-500">Use for audit work involving RBIA, IT Audit, Investigation, or other audit wings together.</p>
                  </button>
                </div>
              </div>
            )}

            <div>
              <FieldLabel required>Task Type</FieldLabel>
              <ChoiceGrid
                options={availableTaskTypes}
                value={form.taskType}
                onChange={(taskType) => setForm({
                  ...form,
                  taskType,
                  isCrossWing: taskType === "GENERAL" ? false : form.isCrossWing,
                  assignmentMode: taskType === "TEAM_BASED" ? "TEAM" : form.assignmentMode,
                  assignedToId: taskType === "TEAM_BASED" ? form.assignedToId : form.assignedToId,
                  teamLeaderId: taskType === "TEAM_BASED" ? (form.teamLeaderId || form.assignedToId) : form.teamLeaderId,
                  teamMemberIds: taskType === "TEAM_BASED" && form.assignedToId
                    ? Array.from(new Set([...form.teamMemberIds, form.assignedToId]))
                    : form.teamMemberIds,
                })}
                columns={availableTaskTypes.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-3"}
              />
            </div>

            <div>
              <FieldLabel required>Priority</FieldLabel>
              <ChoiceGrid
                options={PRIORITIES as any}
                value={form.priority}
                onChange={(priority) => setForm({ ...form, priority })}
                columns="sm:grid-cols-4"
              />
            </div>
          </section>

          <section className="space-y-4">
            <StepHeader icon={FileText} label="Step 2" title="Write the Task Details" />
            <div>
              <FieldLabel required>Task Name</FieldLabel>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Example: Review Sample Regulator circular response"
                className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                required
              />
            </div>

            <div>
              <FieldLabel required>Description / Instructions</FieldLabel>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Write the work instruction, expected output, and any important note."
                rows={5}
                className="w-full px-4 py-3 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 resize-none"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel>Received From</FieldLabel>
                <input type="text" value={form.receivedFrom} onChange={(e) => setForm({ ...form, receivedFrom: e.target.value })} placeholder="Example: Sample Regulator" className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
              </div>
              <div>
                <FieldLabel>Received Date</FieldLabel>
                <input type="date" value={form.receivedDate} onChange={(e) => setForm({ ...form, receivedDate: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <StepHeader icon={CalendarDays} label="Step 3" title="Set the Dates" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabel required>Assignment Date</FieldLabel>
                <input type="date" value={form.assignmentDate} onChange={(e) => setForm({ ...form, assignmentDate: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" required />
              </div>
              <div>
                <FieldLabel>Start Date</FieldLabel>
                <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" />
              </div>
              <div>
                <FieldLabel required>Deadline</FieldLabel>
                <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400" required />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <StepHeader icon={ClipboardList} label="Step 4" title="Add Division-Specific Information" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              {(form.taskType === "TEAM_BASED" || form.taskType === "INVESTIGATION") && (
                <>
                  <div className="sm:col-span-2">
                    <FieldLabel>Branch / Entity</FieldLabel>
                    <div className="rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
                      <div className="relative">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          value={branchSearch}
                          onChange={(e) => setBranchSearch(e.target.value)}
                          placeholder="Search sample branches or demo entities"
                          className="w-full h-10 pl-9 pr-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm bg-white dark:bg-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                        {filteredBranches.map((branch) => {
                          const selected = selectedBranches.includes(branch);
                          return (
                            <button
                              key={branch}
                              type="button"
                              onClick={() => toggleBranch(branch)}
                              className={`text-left px-3 py-2 rounded-sm border text-xs transition-colors ${
                                selected
                                  ? "bg-teal-50 border-teal-300 text-teal-800 font-semibold"
                                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-teal-300"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin size={12} />
                                {branch}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={form.branchEntity}
                        onChange={(e) => setForm({ ...form, branchEntity: e.target.value })}
                        placeholder="Selected branches or manual entity name"
                        className="w-full h-11 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>
                  <div>
                    <FieldLabel>Reference No.</FieldLabel>
                    <input type="text" value={form.referenceNo} onChange={(e) => setForm({ ...form, referenceNo: e.target.value })} placeholder="Example: BB/ICCD/2026/001" className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                </>
              )}
              {form.division === "AUDIT" && (
                <>
                  <div>
                    <FieldLabel>Days for Fieldwork</FieldLabel>
                    <input type="number" min="0" value={form.daysForFieldwork} onChange={(e) => setForm({ ...form, daysForFieldwork: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                  <div>
                    <FieldLabel>Days for Report</FieldLabel>
                    <input type="number" min="0" value={form.daysForReport} onChange={(e) => setForm({ ...form, daysForReport: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                </>
              )}
              {form.taskType === "COMPLIANCE" && (
                <>
                  <div>
                    <FieldLabel>Regulatory Body / Circular</FieldLabel>
                    <input type="text" value={form.regulatoryBody} onChange={(e) => setForm({ ...form, regulatoryBody: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                  <div>
                    <FieldLabel>Subject of Compliance</FieldLabel>
                    <input type="text" value={form.subjectOfCompliance} onChange={(e) => setForm({ ...form, subjectOfCompliance: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                </>
              )}
              {form.taskType === "MONITORING" && (
                <>
                  <div>
                    <FieldLabel>Monitoring Authority</FieldLabel>
                    <input type="text" value={form.monitoringAuthority} onChange={(e) => setForm({ ...form, monitoringAuthority: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                  <div>
                    <FieldLabel>Entity Monitored</FieldLabel>
                    <input type="text" value={form.entityMonitored} onChange={(e) => setForm({ ...form, entityMonitored: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                  </div>
                </>
              )}
              {(form.taskType === "COMPLIANCE" || form.taskType === "MONITORING") && (
                <div>
                  <FieldLabel>Days for Review / Monitoring</FieldLabel>
                  <input type="number" min="0" value={form.daysForReview} onChange={(e) => setForm({ ...form, daysForReview: e.target.value })} className="w-full h-12 px-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base bg-white dark:bg-slate-900" />
                </div>
              )}
              {form.taskType === "GENERAL" && form.division === "AUDIT" && (
                <div className="sm:col-span-2 text-sm text-slate-500 dark:text-slate-400 py-2">
                  General audit tasks only need the main task details, dates, and assignee.
                </div>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <StepHeader icon={UserCheck} label="Step 5" title="Choose Who Will Work on This" />

            <div>
              <FieldLabel required>Assignment Style</FieldLabel>
              <ChoiceGrid
                options={ASSIGNMENT_MODES as any}
                value={isTeamMode ? "TEAM" : "SINGLE"}
                onChange={(value) => setAssignmentMode(value as "SINGLE" | "TEAM")}
                columns="sm:grid-cols-2"
              />
              {form.taskType === "TEAM_BASED" && (
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Team-Based Audit always uses a team leader and members.
                </p>
              )}
            </div>

            {isTeamMode ? (
              <div className="rounded-sm border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 p-4">
                <p className="text-sm font-bold text-blue-900 dark:text-blue-100">Multiple employee task</p>
                <p className="mt-1 text-sm text-blue-800 dark:text-blue-200">
                  Pick one team leader as the accountable owner, then select the other employees who should work on the task.
                </p>
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs font-semibold text-blue-800 dark:text-blue-200 uppercase tracking-wider mb-2">Team Leader</p>
                    {selectedLeader ? (
                      <EmployeeCard employee={selectedLeader} selected onClick={() => setForm({ ...form, teamLeaderId: "", assignedToId: "" })} compact />
                    ) : (
                      <div className="rounded-sm border border-dashed border-blue-300 dark:border-blue-800 p-3 text-sm text-blue-800 dark:text-blue-200">
                        No leader selected yet.
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-blue-800 dark:text-blue-200 uppercase tracking-wider mb-2">Selected Employees ({selectedTeamMembers.length}/5)</p>
                    {selectedTeamMembers.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedTeamMembers.map((employee) => (
                          <span key={employee.id} className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-sm bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {employee.name}
                            {String(employee.id) === form.teamLeaderId && <span className="text-blue-700 dark:text-blue-300">Leader</span>}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-sm border border-dashed border-blue-300 dark:border-blue-800 p-3 text-sm text-blue-800 dark:text-blue-200">
                        No members selected yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : selectedAssignee && (
              <div className="rounded-sm border border-teal-200 bg-slate-100 dark:bg-slate-800 p-3">
                <p className="text-xs font-semibold text-teal-300 mb-2 uppercase tracking-wider">Selected Assignee</p>
                <EmployeeCard employee={selectedAssignee} selected onClick={() => setForm({ ...form, assignedToId: "" })} compact />
              </div>
            )}

            {!isTeamMode && (
              <>
                <div className="relative">
                  <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
                  <input
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    placeholder={form.isCrossWing ? "Search all Audit employees by name, ID, designation, or wing" : "Search employee by name, ID, designation, or wing"}
                    className="w-full h-12 pl-11 pr-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                  />
                </div>
                {form.isCrossWing && (
                  <div className="rounded-sm border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                    Cross-wing mode is on. The employee list includes all Audit wings; the task remains filed under {form.wing}.
                  </div>
                )}

                {employeesError ? (
                  <div className="rounded-sm border border-red-100 bg-red-50 p-4 text-sm text-red-700">Employee list is unavailable for this division.</div>
                ) : employeesLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 rounded-sm bg-slate-50 dark:bg-slate-950 animate-pulse" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredAssignees.map((employee) => (
                      <EmployeeCard
                        key={employee.id}
                        employee={employee}
                        selected={form.assignedToId === String(employee.id)}
                        onClick={() => setForm({ ...form, assignedToId: String(employee.id) })}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {isTeamMode && (
            <section className="space-y-4">
              <StepHeader icon={Users} label="Step 6" title="Choose Team Leader and Members" />

              <div className="rounded-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Team selection</p>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Select 2 to 5 employees. One must be marked as Team Leader.</p>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-sm bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {selectedTeamMembers.length}/5 selected
                  </span>
                </div>
              </div>

              <div className="relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 dark:text-slate-400" />
                <input
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder={form.isCrossWing ? "Search team members across Audit wings" : "Search team members by name, ID, designation, or wing"}
                  className="w-full h-12 pl-11 pr-4 rounded-sm border border-slate-200 dark:border-slate-800 text-base focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                />
              </div>
              {form.isCrossWing && (
                <div className="rounded-sm border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
                  Cross-wing mode is on. You can select employees from any Audit wing; the task remains filed under {form.wing}.
                </div>
              )}
              {employeesError ? (
                <div className="rounded-sm border border-red-100 bg-red-50 p-4 text-sm text-red-700">Employee list is unavailable for this division.</div>
              ) : employeesLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 rounded-sm bg-slate-50 dark:bg-slate-950 animate-pulse" />)}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredTeamMembers.map((employee) => {
                    const id = String(employee.id);
                    const selectedAsMember = form.teamMemberIds.includes(id);
                    const selectedAsLeader = form.teamLeaderId === id;
                    return (
                      <div key={employee.id} className={`rounded-sm border ${selectedAsLeader ? "border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30" : selectedAsMember ? "border-teal-300 dark:border-teal-800 bg-slate-100 dark:bg-slate-800" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"}`}>
                        <EmployeeCard employee={employee} selected={selectedAsMember || selectedAsLeader} onClick={() => toggleTeamMember(id)} compact />
                        <div className="px-3 pb-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setTeamLeader(id)}
                            className={`flex-1 h-9 rounded-sm text-xs font-semibold transition-colors ${selectedAsLeader ? "bg-blue-600 text-white" : "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/60"}`}
                          >
                            Team Leader
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleTeamMember(id)}
                            className={`flex-1 h-9 rounded-sm text-xs font-semibold transition-colors ${selectedAsMember ? "bg-teal-600 text-white" : "bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-zinc-200 dark:hover:bg-slate-800"}`}
                          >
                            Team Member
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <div className="sticky bottom-0 -mx-6 -mb-6 px-6 py-4 bg-white dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Required: task name, description, deadline, and {isTeamMode ? "team leader plus at least one member" : "assignee"}.
            </p>
            <div className="flex justify-end gap-3">
              <Link to="/tasks" className="px-5 py-3 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors">Cancel</Link>
              <button type="submit" disabled={createMutation.isPending} className="px-6 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-bold rounded-sm transition-colors">
                {createMutation.isPending ? "Creating..." : "Create Task"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
