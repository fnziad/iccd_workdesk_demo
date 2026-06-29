import { api } from '@/lib/api';

const mapTask = (task: any) => {
  if (!task) return task;
  return {
    ...task,
    trackingId: task.tracking_id ?? task.trackingId,
    taskType: task.task_type ?? task.taskType,
    isTeamTask: task.is_team_task ?? task.isTeamTask,
    isCrossWing: task.is_cross_wing ?? task.isCrossWing,
    startDate: task.start_date ?? task.startDate,
    createdAt: task.created_at ?? task.createdAt,
    updatedAt: task.updated_at ?? task.updatedAt,
    assigneeId: task.assignee_id ?? task.assigneeId,
    assigneeName: task.assignee_name ?? task.assigneeName,
    creatorId: task.creator_id ?? task.creatorId,
    creatorName: task.creator_name ?? task.creatorName,
    receivedFrom: task.received_from ?? task.receivedFrom,
    receivedDate: task.received_date ?? task.receivedDate,
    assignmentDate: task.assignment_date ?? task.assignmentDate,
    completedAt: task.completed_at ?? task.completedAt,
    branchEntity: task.branch_entity ?? task.branchEntity,
    referenceNo: task.reference_no ?? task.referenceNo,
    daysForFieldwork: task.days_for_fieldwork ?? task.daysForFieldwork,
    daysForReport: task.days_for_report ?? task.daysForReport,
    daysForReview: task.days_for_review ?? task.daysForReview,
    regulatoryBody: task.regulatory_body ?? task.regulatoryBody,
    monitoringAuthority: task.monitoring_authority ?? task.monitoringAuthority,
    subjectOfCompliance: task.subject_of_compliance ?? task.subjectOfCompliance,
    entityMonitored: task.entity_monitored ?? task.entityMonitored,
    deletedAt: task.deleted_at ?? task.deletedAt,
    deleteReason: task.delete_reason ?? task.deleted_reason ?? task.deleteReason,
    deleted_reason: task.delete_reason ?? task.deleted_reason,
    updates: (task.updates ?? []).map((update: any) => ({
      ...update,
      userName: update.user_name ?? update.userName,
      statusAtUpdate: update.status_at_update ?? update.statusAtUpdate,
      createdAt: update.created_at ?? update.createdAt,
    })),
    subtasks: (task.subtasks ?? []).map((subtask: any) => ({
      ...subtask,
      trackingId: subtask.tracking_id ?? subtask.trackingId,
      assigneeId: subtask.assignee_id ?? subtask.assigneeId,
      assigneeName: subtask.assignee_name ?? subtask.assigneeName,
      completedAt: subtask.completed_at ?? subtask.completedAt,
      createdAt: subtask.created_at ?? subtask.createdAt,
    })),
    teamMembers: (task.team_members ?? task.teamMembers ?? []).map((member: any) => ({
      ...member,
      userId: member.user_id ?? member.userId,
      memberName: member.member_name ?? member.memberName,
      isLeader: member.is_leader ?? member.isLeader,
      createdAt: member.created_at ?? member.createdAt,
    })),
    attachments: (task.attachments ?? []).map((file: any) => ({
      ...file,
      originalFilename: file.original_filename ?? file.originalFilename,
      fileSize: file.file_size ?? file.fileSize,
      uploadedById: file.uploaded_by_id ?? file.uploadedById,
      uploadedByName: file.uploaded_by_name ?? file.uploadedByName,
      createdAt: file.created_at ?? file.createdAt,
    })),
    partnershipRequests: (task.partnership_requests ?? task.partnershipRequests ?? []).map((request: any) => ({
      ...request,
      requesterId: request.requester_id ?? request.requesterId,
      requesterName: request.requester_name ?? request.requesterName,
      partnerId: request.partner_id ?? request.partnerId,
      partnerName: request.partner_name ?? request.partnerName,
      createdAt: request.created_at ?? request.createdAt,
    })),
    partnership_requests: task.partnership_requests ?? task.partnershipRequests ?? [],
    forwardingHistory: task.forwarding_history ?? task.forwardingHistory ?? [],
  };
};

const mapTaskList = (data: any) => ({
  ...data,
  tasks: (data?.tasks ?? []).map(mapTask),
  total: data?.meta?.total ?? data?.total ?? 0,
  page: data?.meta?.page ?? data?.page ?? 1,
  limit: data?.meta?.limit ?? data?.limit ?? 30,
  totalPages: data?.meta?.total_pages ?? data?.totalPages ?? 1,
});

const toTaskPayload = (taskData: any) => ({
  ...taskData,
  task_type: taskData.task_type ?? taskData.taskType,
  wing: taskData.wing,
  is_cross_wing: taskData.is_cross_wing ?? taskData.isCrossWing,
  received_from: taskData.received_from ?? taskData.receivedFrom,
  received_date: taskData.received_date ?? taskData.receivedDate,
  assignment_date: taskData.assignment_date ?? taskData.assignmentDate,
  start_date: taskData.start_date ?? taskData.startDate,
  assigned_to_id: taskData.assigned_to_id ?? taskData.assignedToId,
  team_leader_id: taskData.team_leader_id ?? taskData.teamLeaderId,
  team_member_ids: taskData.team_member_ids ?? taskData.teamMemberIds,
  is_team_task: taskData.is_team_task ?? taskData.isTeamTask,
  branch_entity: taskData.branch_entity ?? taskData.branchEntity,
  reference_no: taskData.reference_no ?? taskData.referenceNo,
  days_for_fieldwork: taskData.days_for_fieldwork ?? taskData.daysForFieldwork,
  days_for_report: taskData.days_for_report ?? taskData.daysForReport,
  days_for_review: taskData.days_for_review ?? taskData.daysForReview,
  regulatory_body: taskData.regulatory_body ?? taskData.regulatoryBody,
  monitoring_authority: taskData.monitoring_authority ?? taskData.monitoringAuthority,
  subject_of_compliance: taskData.subject_of_compliance ?? taskData.subjectOfCompliance,
  entity_monitored: taskData.entity_monitored ?? taskData.entityMonitored,
});

export const tasksApi = {
  listTasks: async (params: any) => {
    const { data } = await api.get('/tasks', { params });
    return mapTaskList(data);
  },
  getTask: async (id: number) => {
    const { data } = await api.get(`/tasks/${id}`);
    return mapTask(data);
  },
  createTask: async (taskData: any) => {
    const { data } = await api.post('/tasks', toTaskPayload(taskData));
    return data;
  },
  updateTask: async (id: number, taskData: any) => {
    const { data } = await api.put(`/tasks/${id}`, toTaskPayload(taskData));
    return data;
  },
  updateStatus: async (id: number, statusData: any) => {
    const { data } = await api.put(`/tasks/${id}/status`, statusData);
    return data;
  },
  reopenTask: async (id: number, reopenData: any) => {
    const { data } = await api.post(`/tasks/${id}/reopen`, reopenData);
    return data;
  },
  forwardTask: async (id: number, forwardData: any) => {
    const { data } = await api.post(`/tasks/${id}/forward`, forwardData);
    return data;
  },
  reassignTask: async (id: number, reassignData: any) => {
    const { data } = await api.post(`/tasks/${id}/reassign`, reassignData);
    return data;
  },
  addUpdate: async (params: { taskId: number, content: string }) => {
    const { data } = await api.post(`/tasks/${params.taskId}/updates`, { content: params.content });
    return data;
  },
  createSubtask: async (params: { taskId: number, title: string, description?: string, assignedToId: number, deadline?: string }) => {
    const { data } = await api.post(`/tasks/${params.taskId}/subtasks`, {
      title: params.title,
      description: params.description,
      assigned_to_id: params.assignedToId,
      deadline: params.deadline,
    });
    return data;
  },
  updateSubtaskStatus: async (params: { subtaskId: number, status: string }) => {
    const { data } = await api.put(`/tasks/subtasks/${params.subtaskId}/status`, { status: params.status });
    return data;
  },
  addTeamMember: async (params: { taskId: number, userId: number, isLeader?: boolean }) => {
    const { data } = await api.post(`/tasks/${params.taskId}/team-members`, {
      user_id: params.userId,
      is_leader: params.isLeader || false,
    });
    return data;
  },
  removeTeamMember: async (params: { taskId: number, userId: number }) => {
    const { data } = await api.delete(`/tasks/${params.taskId}/team-members/${params.userId}`);
    return data;
  },
  requestPartnership: async (params: { taskId: number, partnerId: number, reason?: string }) => {
    const { data } = await api.post(`/tasks/${params.taskId}/partnership-requests`, {
      partner_id: params.partnerId,
      reason: params.reason,
    });
    return data;
  },
  decidePartnership: async (params: { requestId: number, approved: boolean, rejectionReason?: string }) => {
    const { data } = await api.put(`/tasks/partnership-requests/${params.requestId}`, {
      approved: params.approved,
      rejection_reason: params.rejectionReason,
    });
    return data;
  },
  deleteTask: async (id: number, deleteData: any) => {
    const { data } = await api.delete(`/tasks/${id}`, { data: deleteData });
    return data;
  },
  listDeleted: async () => {
    const { data } = await api.get('/tasks/deleted');
    return mapTaskList(data);
  },
  restoreTask: async (id: number) => {
    const { data } = await api.post(`/tasks/${id}/restore`);
    return data;
  },
  permanentlyDelete: async (id: number) => {
    const { data } = await api.delete(`/tasks/${id}/permanent`);
    return data;
  },
  uploadAttachment: async (id: number, formData: FormData) => {
    const { data } = await api.post(`/tasks/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return data;
  },
  downloadAttachmentUrl: (fileId: string) => `/api/v1/tasks/attachments/${fileId}/download`,
  deleteAttachment: async (fileId: string) => {
    const { data } = await api.delete(`/tasks/attachments/${fileId}`);
    return data;
  }
};
