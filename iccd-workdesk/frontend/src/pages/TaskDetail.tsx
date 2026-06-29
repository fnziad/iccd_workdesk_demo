import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tasksApi } from "@/api/tasks";
import { usersApi } from "@/api/users";
import { useAuth } from "@/hooks/useAuth";
import {
  ArrowLeft, Clock, Calendar, User, Building2, Flag,
  MessageSquare, Send, CheckCircle2, PlayCircle, RotateCcw,
  Forward, Trash2, Plus, Users, Handshake, AlertCircle, Download,
  Pencil,
} from "lucide-react";

const PRIORITY_COLORS: Record<string, string> = {
  LOW: "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800",
  NORMAL: "bg-blue-50 text-blue-700 border-blue-200",
  HIGH: "bg-amber-50 text-amber-700 border-amber-200",
  URGENT: "bg-red-50 text-red-700 border-red-200",
};

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  NOT_STARTED: { label: "Not Started", className: "status-notstarted" },
  IN_PROGRESS: { label: "In Progress", className: "status-inprogress" },
  COMPLETED: { label: "Completed", className: "status-completed" },
  OVERDUE: { label: "Overdue", className: "status-overdue" },
  REOPENED: { label: "Reopened", className: "status-pending" },
  ASSIGNEE_DISABLED: { label: "Assignee Disabled", className: "status-overdue" },
};

export default function TaskDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isHead } = useAuth();
  const [updateText, setUpdateText] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState("");
  // Forward modal state
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [forwardToId, setForwardToId] = useState("");
  const [forwardReason, setForwardReason] = useState("");
  // Delete modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskAssigneeId, setSubtaskAssigneeId] = useState("");
  const [teamMemberId, setTeamMemberId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [partnerReason, setPartnerReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState<any>({});

  const taskId = parseInt(id || "0");
  const queryClient = useQueryClient();

  const { data: task, isLoading, isError } = useQuery({
    queryKey: ['tasks', taskId],
    queryFn: () => tasksApi.getTask(taskId),
    enabled: taskId > 0
  });

  const showMutationError = (err: any) => {
    const detail = err.response?.data?.detail;
    setActionError(detail?.message || (typeof detail === "string" ? detail : err.message) || "Action failed");
  };

  const updateStatusMutation = useMutation({
    mutationFn: (data: { id: number, status: string, note: string }) => tasksApi.updateStatus(data.id, { status: data.status, note: data.note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setShowStatusModal(false);
      setStatusNote("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const reopenMutation = useMutation({
    mutationFn: (reason: string) => tasksApi.reopenTask(taskId, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setShowStatusModal(false);
      setStatusNote("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const addUpdateMutation = useMutation({
    mutationFn: tasksApi.addUpdate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setUpdateText("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const forwardMutation = useMutation({
    mutationFn: ({ toUserId, reason }: { toUserId: number; reason: string }) =>
      tasksApi.forwardTask(taskId, { to_user_id: toUserId, reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setShowForwardModal(false);
      setForwardToId("");
      setForwardReason("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const deleteMutation = useMutation({
    mutationFn: (reason: string) => tasksApi.deleteTask(taskId, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      navigate('/tasks');
    },
    onError: showMutationError,
  });

  const editMutation = useMutation({
    mutationFn: (payload: any) => tasksApi.updateTask(taskId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setShowEditModal(false);
      setActionError("");
    },
    onError: showMutationError,
  });

  const { data: usersData } = useQuery({
    queryKey: ['users', 'list', { division: task?.division, limit: 200 }],
    queryFn: () => usersApi.listUsers({ division: task?.division, limit: 200 }),
    enabled: !!task?.division,
  });

  const handleStatusChange = (status: string) => {
    setNewStatus(status);
    setShowStatusModal(true);
  };

  const confirmStatusChange = () => {
    if (newStatus === "REOPENED") {
      reopenMutation.mutate(statusNote || "Reopened from task detail");
      return;
    }
    updateStatusMutation.mutate({
      id: taskId,
      status: newStatus as any,
      note: statusNote || `Status changed to ${newStatus}`,
    });
  };

  const createSubtaskMutation = useMutation({
    mutationFn: () => tasksApi.createSubtask({
      taskId,
      title: subtaskTitle,
      assignedToId: parseInt(subtaskAssigneeId),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setSubtaskTitle("");
      setSubtaskAssigneeId("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const updateSubtaskMutation = useMutation({
    mutationFn: ({ subtaskId, status }: { subtaskId: number; status: string }) => tasksApi.updateSubtaskStatus({ subtaskId, status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', taskId] }),
    onError: showMutationError,
  });

  const addTeamMemberMutation = useMutation({
    mutationFn: () => tasksApi.addTeamMember({ taskId, userId: parseInt(teamMemberId) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setTeamMemberId("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const removeTeamMemberMutation = useMutation({
    mutationFn: (userId: number) => tasksApi.removeTeamMember({ taskId, userId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', taskId] }),
    onError: showMutationError,
  });

  const requestPartnershipMutation = useMutation({
    mutationFn: () => tasksApi.requestPartnership({ taskId, partnerId: parseInt(partnerId), reason: partnerReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setPartnerId("");
      setPartnerReason("");
      setActionError("");
    },
    onError: showMutationError,
  });

  const decidePartnershipMutation = useMutation({
    mutationFn: ({ requestId, approved }: { requestId: number; approved: boolean }) => tasksApi.decidePartnership({ requestId, approved }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', taskId] }),
    onError: showMutationError,
  });

  const uploadMutation = useMutation({
    mutationFn: (formData: FormData) => tasksApi.uploadAttachment(taskId, formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setActionError("");
    },
    onError: showMutationError,
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: tasksApi.deleteAttachment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] });
      setActionError("");
    },
    onError: showMutationError,
  });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const formData = new FormData();
      formData.append("file", file);
      uploadMutation.mutate(formData);
    }
  };

  const handleAddUpdate = () => {
    if (!updateText.trim()) return;
    addUpdateMutation.mutate({
      taskId,
      content: updateText,
    });
  };

  const toDateInput = (value?: string | null) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
  };

  const fromDateInput = (value?: string) => value ? `${value}T00:00:00` : null;

  const openEditModal = () => {
    setEditForm({
      title: task.title || "",
      description: task.description || "",
      priority: task.priority || "NORMAL",
      assignedToId: task.assigneeId || task.assignee_id || "",
      receivedFrom: task.receivedFrom || task.received_from || "",
      receivedDate: toDateInput(task.receivedDate || task.received_date),
      assignmentDate: toDateInput(task.assignmentDate || task.assignment_date),
      startDate: toDateInput(task.startDate || task.start_date),
      deadline: toDateInput(task.deadline),
      branchEntity: task.branchEntity || task.branch_entity || "",
      referenceNo: task.referenceNo || task.reference_no || "",
      daysForFieldwork: task.daysForFieldwork || task.days_for_fieldwork || "",
      daysForReport: task.daysForReport || task.days_for_report || "",
      daysForReview: task.daysForReview || task.days_for_review || "",
      regulatoryBody: task.regulatoryBody || task.regulatory_body || "",
      subjectOfCompliance: task.subjectOfCompliance || task.subject_of_compliance || "",
      monitoringAuthority: task.monitoringAuthority || task.monitoring_authority || "",
      entityMonitored: task.entityMonitored || task.entity_monitored || "",
    });
    setShowEditModal(true);
  };

  const submitEdit = () => {
    editMutation.mutate({
      title: editForm.title,
      description: editForm.description,
      priority: editForm.priority,
      assignedToId: editForm.assignedToId ? parseInt(editForm.assignedToId) : null,
      receivedFrom: editForm.receivedFrom || null,
      receivedDate: fromDateInput(editForm.receivedDate),
      assignmentDate: fromDateInput(editForm.assignmentDate),
      startDate: fromDateInput(editForm.startDate),
      deadline: fromDateInput(editForm.deadline),
      branchEntity: editForm.branchEntity || null,
      referenceNo: editForm.referenceNo || null,
      daysForFieldwork: editForm.daysForFieldwork ? parseInt(editForm.daysForFieldwork) : null,
      daysForReport: editForm.daysForReport ? parseInt(editForm.daysForReport) : null,
      daysForReview: editForm.daysForReview ? parseInt(editForm.daysForReview) : null,
      regulatoryBody: editForm.regulatoryBody || null,
      subjectOfCompliance: editForm.subjectOfCompliance || null,
      monitoringAuthority: editForm.monitoringAuthority || null,
      entityMonitored: editForm.entityMonitored || null,
    });
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="h-8 bg-slate-50 dark:bg-slate-950 rounded animate-pulse w-1/3" />
        <div className="h-64 bg-slate-50 dark:bg-slate-950 rounded animate-pulse" />
      </div>
    );
  }

  if (isError || !task) {
    return (
      <div className="max-w-5xl mx-auto text-center py-16">
        <AlertCircle size={32} className="mx-auto text-red-300 mb-3" />
        <p className="text-slate-500 dark:text-slate-400">{isError ? "Could not load task details" : "Task not found"}</p>
        <Link to="/tasks" className="text-slate-700 dark:text-slate-300 text-sm hover:underline mt-2 inline-block">
          Back to Tasks
        </Link>
      </div>
    );
  }

  const statusConfig = STATUS_CONFIG[task.status] || STATUS_CONFIG.NOT_STARTED;
  const canEditTask = isHead || user?.id === (task.creatorId || task.creator_id);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link to="/tasks" className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:text-slate-300 transition-colors">
          <ArrowLeft size={16} />
          Back to Tasks
        </Link>
        <div className="flex items-center gap-2">
          {canEditTask && (
            <button onClick={openEditModal} className="inline-flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-sm transition-colors">
              <Pencil size={14} /> Edit Task
            </button>
          )}
          {isHead && (
            <button onClick={() => setShowDeleteModal(true)} className="inline-flex items-center gap-2 px-3 py-2 bg-white dark:bg-slate-900 border border-red-500/30 hover:bg-red-50 text-red-700 text-sm font-medium rounded-sm transition-colors">
              <Trash2 size={14} /> Delete Task
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 p-3 rounded-sm bg-red-50 text-red-700 text-xs border border-red-100">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Task Details & Workflows */}
        <div className="lg:col-span-2 space-y-6">
          <div className="minimal-card p-6">
            <div className="flex flex-wrap items-start gap-3 mb-4">
              {task.trackingId && (
                <span className="text-xs px-2 py-0.5 rounded-sm bg-teal-50 text-teal-700 font-mono-data font-bold border border-teal-100">
                  {task.trackingId}
                </span>
              )}
              <span className={`status-badge ${statusConfig.className}`}>{statusConfig.label}</span>
              <span className={`text-xs px-2 py-0.5 rounded-sm font-medium ${PRIORITY_COLORS[task.priority] || ""}`}>{task.priority}</span>
              <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium">{task.division}</span>
              <span className="text-xs px-2 py-0.5 rounded-sm bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-medium">{(task.task_type || task.taskType || "").replace(/_/g, " ")}</span>
              {task.isCrossWing && (
                <span className="text-xs px-2 py-0.5 rounded-sm bg-blue-50 text-blue-700 font-semibold border border-blue-100">
                  CROSS-WING
                </span>
              )}
            </div>

            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-4">{task.title}</h1>
            {task.description && <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6 whitespace-pre-wrap">{task.description}</p>}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <User size={14} className="text-slate-600 dark:text-slate-400" />
                <div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Created By</p>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{task.creator_name || task.creatorName}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <User size={14} className="text-slate-600 dark:text-slate-400" />
                <div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Assigned To</p>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{task.assignee_name || task.assigneeName || "—"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar size={14} className="text-slate-600 dark:text-slate-400" />
                <div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Start Date</p>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 font-mono-data">
                    {(task.start_date || task.startDate) ? new Date(task.start_date || task.startDate).toLocaleDateString("en-GB") : "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock size={14} className="text-slate-600 dark:text-slate-400" />
                <div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Deadline</p>
                  <p className={`text-xs font-medium font-mono-data ${task.status === "OVERDUE" ? "text-red-700" : "text-slate-700 dark:text-slate-300"}`}>
                    {task.deadline ? new Date(task.deadline).toLocaleDateString("en-GB") : "—"}
                  </p>
                </div>
              </div>
              {(task.received_from || task.receivedFrom) && (
                <div className="flex items-center gap-2.5">
                  <Building2 size={14} className="text-slate-600 dark:text-slate-400" />
                  <div>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Received From</p>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{task.received_from || task.receivedFrom}</p>
                  </div>
                </div>
              )}
              {(task.reference_no || task.referenceNo) && (
                <div className="flex items-center gap-2.5">
                  <Flag size={14} className="text-slate-600 dark:text-slate-400" />
                  <div>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 uppercase tracking-wider">Reference No.</p>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300 font-mono-data">{task.reference_no || task.referenceNo}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* Rest of the left column (Subtasks, Team, Partnerships) */}
          {task.subtasks.length > 0 && (
            <div className="minimal-card p-5">
              <h3 className="section-title mb-4">Subtasks</h3>
              <div className="space-y-3">
                {task.subtasks.map((sub) => (
                  <div key={sub.id} className="p-3 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {sub.trackingId && <span className="mr-2 text-[10px] font-mono-data text-teal-700">{sub.trackingId}</span>}
                        {sub.title}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-sm ${
                        sub.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" :
                        sub.status === "IN_PROGRESS" ? "bg-blue-50 text-blue-700" :
                        "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400"
                      }`}>{sub.status.replace(/_/g, " ")}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{sub.assigneeName}</p>
                    <div className="flex gap-2 mt-2">
                      {sub.status === "NOT_STARTED" && (
                        <button onClick={() => updateSubtaskMutation.mutate({ subtaskId: sub.id, status: "IN_PROGRESS" })} className="text-[10px] px-2 py-1 rounded bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-500/20 transition-colors">Start</button>
                      )}
                      {sub.status !== "COMPLETED" && (
                        <button onClick={() => updateSubtaskMutation.mutate({ subtaskId: sub.id, status: "COMPLETED" })} className="text-[10px] px-2 py-1 rounded bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-500/20 transition-colors">Complete</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isHead && task.status !== "COMPLETED" && (
            <div className="minimal-card p-5">
              <h3 className="section-title mb-4 flex items-center gap-2"><Plus size={14} /> Add Subtask</h3>
              <div className="space-y-3">
                <input value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} placeholder="Subtask title" className="w-full h-9 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                <select value={subtaskAssigneeId} onChange={(e) => setSubtaskAssigneeId(e.target.value)} className="w-full h-9 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm bg-white dark:bg-slate-900">
                  <option value="">Assign to...</option>
                  {usersData?.users?.map((u: any) => <option key={u.id} value={u.id}>{u.name} — {u.designation}</option>)}
                </select>
                <button
                  onClick={() => createSubtaskMutation.mutate()}
                  disabled={!subtaskTitle.trim() || !subtaskAssigneeId || createSubtaskMutation.isPending}
                  className="w-full h-9 rounded-sm bg-teal-600 text-white text-sm disabled:opacity-50"
                >
                  Add Subtask
                </button>
              </div>
            </div>
          )}

          {task.teamMembers.length > 0 && (
            <div className="minimal-card p-5">
              <h3 className="section-title mb-4">Team</h3>
              <div className="space-y-2">
                {task.teamMembers.map((member) => (
                  <div key={member.id} className="flex items-center gap-3 p-2 rounded-sm hover:bg-white dark:bg-slate-900">
                    <div className={`w-7 h-7 rounded-sm flex items-center justify-center text-xs font-semibold ${
                      member.isLeader ? "bg-teal-100 text-teal-300" : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400"
                    }`}>{member.memberName?.charAt(0) || "U"}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{member.memberName}</p>
                      {member.isLeader && <span className="text-[9px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">LEADER</span>}
                    </div>
                    {isHead && !member.isLeader && (
                      <button onClick={() => removeTeamMemberMutation.mutate(member.userId)} className="text-[10px] px-2 py-1 rounded bg-red-50 text-red-700">Remove</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {isHead && (
            <div className="minimal-card p-5">
              <h3 className="section-title mb-4 flex items-center gap-2"><Users size={14} /> Add Team Member</h3>
              <div className="space-y-3">
                <select value={teamMemberId} onChange={(e) => setTeamMemberId(e.target.value)} className="w-full h-9 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm bg-white dark:bg-slate-900">
                  <option value="">Select employee...</option>
                  {usersData?.users?.map((u: any) => <option key={u.id} value={u.id}>{u.name} — {u.designation}</option>)}
                </select>
                <button
                  onClick={() => addTeamMemberMutation.mutate()}
                  disabled={!teamMemberId || addTeamMemberMutation.isPending}
                  className="w-full h-9 rounded-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm disabled:opacity-50"
                >
                  Add Member
                </button>
              </div>
            </div>
          )}

          <div className="minimal-card p-5">
            <h3 className="section-title mb-4 flex items-center gap-2"><Handshake size={14} /> Partnerships</h3>
            {(task.partnershipRequests || []).length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">No partnership requests</p>
            ) : (
              <div className="space-y-2 mb-4">
                {task.partnershipRequests.map((request: any) => (
                  <div key={request.id} className="p-3 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{request.partnerName}</p>
                        <p className="text-[10px] text-slate-600 dark:text-slate-400">{request.status}</p>
                      </div>
                      {isHead && request.status === "PENDING" && (
                        <div className="flex gap-1">
                          <button onClick={() => decidePartnershipMutation.mutate({ requestId: request.id, approved: true })} className="text-[10px] px-2 py-1 rounded bg-emerald-50 text-emerald-700">Approve</button>
                          <button onClick={() => decidePartnershipMutation.mutate({ requestId: request.id, approved: false })} className="text-[10px] px-2 py-1 rounded bg-red-50 text-red-700">Reject</button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="space-y-3">
              <select value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className="w-full h-9 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm bg-white dark:bg-slate-900">
                <option value="">Request partner...</option>
                {usersData?.users?.map((u: any) => <option key={u.id} value={u.id}>{u.name} — {u.designation}</option>)}
              </select>
              <input value={partnerReason} onChange={(e) => setPartnerReason(e.target.value)} placeholder="Reason (optional)" className="w-full h-9 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
              <button
                onClick={() => requestPartnershipMutation.mutate()}
                disabled={!partnerId || requestPartnershipMutation.isPending}
                className="w-full h-9 rounded-sm bg-teal-600 text-white text-sm disabled:opacity-50"
              >
                Request Partnership
              </button>
            </div>
          </div>

        </div>
        
        {/* Right Column: Next Actions, Timeline & Attachments */}
        <div className="space-y-6">
          <div className="minimal-card p-5 shadow-sm">
            <h3 className="section-title mb-4 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-teal-500" /> Next Actions
            </h3>
            <div className="flex flex-col gap-2">
              {task.status === "NOT_STARTED" && (
                <button onClick={() => handleStatusChange("IN_PROGRESS")} className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-sm transition-colors">
                  <PlayCircle size={16} /> Start Working
                </button>
              )}
              {(task.status === "IN_PROGRESS" || task.status === "OVERDUE" || task.status === "REOPENED") && (
                <button onClick={() => handleStatusChange("COMPLETED")} className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-sm transition-colors">
                  <CheckCircle2 size={16} /> Mark as Complete
                </button>
              )}
              {task.status === "COMPLETED" && (
                <button onClick={() => handleStatusChange("REOPENED")} className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium rounded-sm transition-colors">
                  <RotateCcw size={16} /> Reopen Task
                </button>
              )}
              {task.status !== "COMPLETED" && (
                <button onClick={() => setShowForwardModal(true)} className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 text-sm font-medium rounded-sm transition-colors mt-2">
                  <Forward size={16} /> Forward to another user
                </button>
              )}
            </div>
          </div>

          <div className="minimal-card p-5 shadow-sm">
            <h3 className="section-title mb-4 flex items-center gap-2">
              <MessageSquare size={16} className="text-teal-500" /> Post Update
            </h3>
            <textarea
              value={updateText}
              onChange={(e) => setUpdateText(e.target.value)}
              placeholder="Write a progress update..."
              rows={3}
              className="w-full px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 resize-none"
            />
            <button
              onClick={handleAddUpdate}
              disabled={!updateText.trim() || addUpdateMutation.isPending}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-medium rounded-sm transition-colors"
            >
              <Send size={14} /> Post Update
            </button>
          </div>

          <div className="minimal-card p-5">
            <h3 className="section-title mb-4">Activity Timeline</h3>
            {task.updates.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 text-center py-8">No updates yet</p>
            ) : (
              <div className="space-y-4">
                {task.updates.map((update: any, index: number) => (
                  <div key={update.id} className="flex gap-3 relative">
                    {index < task.updates.length - 1 && <div className="absolute left-[15px] top-8 w-px h-full bg-slate-50 dark:bg-slate-950" />}
                    <div className="w-8 h-8 rounded-sm bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 text-xs font-semibold shrink-0">
                      {update.userName?.charAt(0) || "U"}
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{update.userName}</span>
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 font-mono-data">{new Date(update.createdAt).toLocaleString("en-GB")}</span>
                      </div>
                      {update.statusAtUpdate && (
                        <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 mb-1">{update.statusAtUpdate.replace(/_/g, " ")}</span>
                      )}
                      <p className="text-sm text-slate-600 dark:text-slate-400">{update.content}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="minimal-card p-5">
            <h3 className="section-title mb-4">Attachments</h3>
            {task.attachments && task.attachments.length > 0 && (
              <div className="space-y-2 mb-4">
                {task.attachments.map((file: any) => (
                  <div key={file.id} className="flex flex-col gap-2 p-3 rounded-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{file.original_filename || file.originalFilename}</span>
                      <span className="text-[10px] text-slate-600 dark:text-slate-400">{(file.file_size || file.fileSize || 0) / 1024 < 1024 ? `${((file.file_size || file.fileSize || 0) / 1024).toFixed(1)} KB` : `${((file.file_size || file.fileSize || 0) / (1024 * 1024)).toFixed(1)} MB`} • Uploaded by {file.uploaded_by_name || file.uploadedByName}</span>
                    </div>
                    <div className="flex items-center justify-end gap-2 mt-1">
                      <a
                        href={tasksApi.downloadAttachmentUrl(file.id)}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-teal-300 hover:bg-teal-100"
                      >
                        <Download size={12} /> Download
                      </a>
                      {isHead && (
                        <button
                          onClick={() => deleteAttachmentMutation.mutate(file.id)}
                          disabled={deleteAttachmentMutation.isPending}
                          className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <input 
              type="file" 
              onChange={handleFileUpload} 
              disabled={uploadMutation.isPending}
              className="block w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-sm file:border-0 file:text-sm file:font-semibold file:bg-slate-100 dark:bg-slate-800 file:text-teal-300 hover:file:bg-teal-100 cursor-pointer disabled:opacity-50" 
            />
          </div>
        </div>
      </div>

      {showEditModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Edit Task Details</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Task type, division, wing, and tracking ID stay fixed for audit consistency.</p>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="md:col-span-2 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Task Name</span>
                  <input value={editForm.title || ""} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="md:col-span-2 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Description / Instructions</span>
                  <textarea value={editForm.description || ""} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} rows={4} className="w-full px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm resize-none" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Priority</span>
                  <select value={editForm.priority || "NORMAL"} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm">
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Assignee</span>
                  <select value={editForm.assignedToId || ""} onChange={(e) => setEditForm({ ...editForm, assignedToId: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm">
                    <option value="">Unassigned</option>
                    {usersData?.users?.map((u: any) => <option key={u.id} value={u.id}>{u.name} — {u.designation}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Received From</span>
                  <input value={editForm.receivedFrom || ""} onChange={(e) => setEditForm({ ...editForm, receivedFrom: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Reference No.</span>
                  <input value={editForm.referenceNo || ""} onChange={(e) => setEditForm({ ...editForm, referenceNo: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Received Date</span>
                  <input type="date" value={editForm.receivedDate || ""} onChange={(e) => setEditForm({ ...editForm, receivedDate: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Assignment Date</span>
                  <input type="date" value={editForm.assignmentDate || ""} onChange={(e) => setEditForm({ ...editForm, assignmentDate: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Start Date</span>
                  <input type="date" value={editForm.startDate || ""} onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Deadline</span>
                  <input type="date" value={editForm.deadline || ""} onChange={(e) => setEditForm({ ...editForm, deadline: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-sm border border-slate-200 dark:border-slate-800 p-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Branch / Entity</span>
                  <input value={editForm.branchEntity || ""} onChange={(e) => setEditForm({ ...editForm, branchEntity: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Regulatory Body</span>
                  <input value={editForm.regulatoryBody || ""} onChange={(e) => setEditForm({ ...editForm, regulatoryBody: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Subject of Compliance</span>
                  <input value={editForm.subjectOfCompliance || ""} onChange={(e) => setEditForm({ ...editForm, subjectOfCompliance: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Monitoring Authority</span>
                  <input value={editForm.monitoringAuthority || ""} onChange={(e) => setEditForm({ ...editForm, monitoringAuthority: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Entity Monitored</span>
                  <input value={editForm.entityMonitored || ""} onChange={(e) => setEditForm({ ...editForm, entityMonitored: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                </label>
                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Fieldwork</span>
                    <input type="number" min="0" value={editForm.daysForFieldwork || ""} onChange={(e) => setEditForm({ ...editForm, daysForFieldwork: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Report</span>
                    <input type="number" min="0" value={editForm.daysForReport || ""} onChange={(e) => setEditForm({ ...editForm, daysForReport: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Review</span>
                    <input type="number" min="0" value={editForm.daysForReview || ""} onChange={(e) => setEditForm({ ...editForm, daysForReview: e.target.value })} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm" />
                  </label>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-3">
              <button onClick={() => setShowEditModal(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-sm transition-colors">Cancel</button>
              <button onClick={submitEdit} disabled={editMutation.isPending || !editForm.title?.trim() || !editForm.description?.trim()} className="px-4 py-2 text-sm bg-teal-600 hover:bg-teal-700 text-white rounded-sm transition-colors disabled:opacity-50">
                {editMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showStatusModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">Change Status</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Mark as <span className="font-medium text-slate-700 dark:text-slate-300">{newStatus.replace(/_/g, " ")}</span>?</p>
            <div className="mb-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Note (optional)</label>
              <textarea value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Add a note about this status change..." rows={3} className="w-full px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 resize-none" />
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowStatusModal(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors">Cancel</button>
              <button onClick={confirmStatusChange} disabled={updateStatusMutation.isPending || reopenMutation.isPending} className="px-4 py-2 text-sm bg-teal-600 hover:bg-teal-700 text-white rounded-sm transition-colors disabled:opacity-50">
                {updateStatusMutation.isPending || reopenMutation.isPending ? "Updating..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showForwardModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">Forward Task</h3>
            <div className="mb-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Forward To <span className="text-red-500">*</span></label>
              <select value={forwardToId} onChange={(e) => setForwardToId(e.target.value)} className="w-full h-10 px-3 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 bg-white dark:bg-slate-900">
                <option value="">Select employee...</option>
                {usersData?.users?.map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name} — {u.designation} ({u.employee_id || u.employeeId})</option>
                ))}
              </select>
            </div>
            <div className="mb-6">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Reason (optional)</label>
              <textarea value={forwardReason} onChange={(e) => setForwardReason(e.target.value)} placeholder="Why are you forwarding this task?" rows={3} className="w-full px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 resize-none" />
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowForwardModal(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors">Cancel</button>
              <button
                onClick={() => forwardMutation.mutate({ toUserId: parseInt(forwardToId), reason: forwardReason })}
                disabled={!forwardToId || forwardMutation.isPending}
                className="px-4 py-2 text-sm bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-sm transition-colors disabled:opacity-50"
              >
                {forwardMutation.isPending ? "Forwarding..." : "Forward Task"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-sm shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">Delete Task</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">This will move the task to the Recycle Bin. It can be restored within 30 days.</p>
            <div className="mb-6">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Reason <span className="text-red-500">*</span></label>
              <textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Provide a reason for deletion..." rows={3} className="w-full px-3 py-2 rounded-sm border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400 resize-none" />
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowDeleteModal(false)} className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:bg-slate-950 rounded-sm transition-colors">Cancel</button>
              <button
                onClick={() => deleteMutation.mutate(deleteReason)}
                disabled={!deleteReason.trim() || deleteMutation.isPending}
                className="px-4 py-2 text-sm bg-red-500 hover:bg-red-600 text-white rounded-sm transition-colors disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete Task"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
