import unittest
from types import SimpleNamespace

from pydantic import ValidationError

from app.core.rbac import (
    role_can_create_task,
    role_can_manage_task,
    role_can_update_task,
    role_can_view_task,
    role_can_view_user,
)
from app.api.v1.routers.dashboard_router import resolve_dashboard_scope
from app.schemas.schemas import AddUpdateRequest
from app.services.task_service import (
    ALLOWED_MANUAL_TRANSITIONS,
    TASK_TYPES_BY_DIVISION,
    VALID_TASK_STATUSES,
)


def user(user_id, role="EMPLOYEE", division="AUDIT", wing="A"):
    return SimpleNamespace(id=user_id, role=role, division=division, wing=wing)


def task(**overrides):
    defaults = {
        "id": 10,
        "division": "AUDIT",
        "wing": "A",
        "created_by_id": 1,
        "assigned_to_id": 2,
        "team_leader_id": 3,
        "team_members": [SimpleNamespace(user_id=4)],
        "subtasks": [SimpleNamespace(assigned_to_id=5)],
        "partnership_requests": [
            SimpleNamespace(partner_id=6, status="APPROVED"),
            SimpleNamespace(partner_id=7, status="PENDING"),
        ],
    }
    defaults.update(overrides)
    return SimpleNamespace(**defaults)


class Phase3WorkflowUnitTests(unittest.TestCase):
    def test_create_scope_matches_prd_roles(self):
        self.assertTrue(role_can_create_task(user(1, "SUPER_ADMIN"), "MONITORING", "Any"))
        self.assertTrue(role_can_create_task(user(2, "ICCD_HEAD"), "COMPLIANCE", "Any"))
        self.assertTrue(role_can_create_task(user(3, "AUDIT_HEAD", "AUDIT"), "AUDIT", "B"))
        self.assertFalse(role_can_create_task(user(4, "AUDIT_HEAD", "AUDIT"), "COMPLIANCE", "A"))
        self.assertTrue(role_can_create_task(user(5, "WING_HEAD", "AUDIT", "A"), "AUDIT", "A"))
        self.assertFalse(role_can_create_task(user(6, "WING_HEAD", "AUDIT", "A"), "AUDIT", "B"))
        self.assertFalse(role_can_create_task(user(7, "EMPLOYEE", "AUDIT", "A"), "AUDIT", "A"))

    def test_task_visibility_includes_workflow_participants(self):
        base_task = task()
        self.assertTrue(role_can_view_task(user(1), base_task))
        self.assertTrue(role_can_view_task(user(2), base_task))
        self.assertTrue(role_can_view_task(user(3), base_task))
        self.assertTrue(role_can_view_task(user(4), base_task))
        self.assertTrue(role_can_view_task(user(5), base_task))
        self.assertTrue(role_can_view_task(user(6), base_task))
        self.assertFalse(role_can_view_task(user(7), base_task))
        self.assertFalse(role_can_view_task(user(8, "EMPLOYEE", "COMPLIANCE", "A"), base_task))

    def test_manage_and_update_are_narrower_than_view(self):
        base_task = task()
        self.assertTrue(role_can_manage_task(user(1), base_task))
        self.assertTrue(role_can_manage_task(user(9, "AUDIT_HEAD", "AUDIT", "Z"), base_task))
        self.assertTrue(role_can_manage_task(user(10, "WING_HEAD", "AUDIT", "A"), base_task))
        self.assertFalse(role_can_manage_task(user(2), base_task))
        self.assertFalse(role_can_manage_task(user(6), base_task))
        self.assertTrue(role_can_update_task(user(2), base_task))
        self.assertTrue(role_can_update_task(user(3), base_task))
        self.assertTrue(role_can_update_task(user(4), base_task))
        self.assertFalse(role_can_update_task(user(5), base_task))

    def test_user_visibility_scope(self):
        audit_head = user(1, "AUDIT_HEAD", "AUDIT", "A")
        wing_head = user(2, "WING_HEAD", "AUDIT", "A")
        self.assertTrue(role_can_view_user(audit_head, user(3, "EMPLOYEE", "AUDIT", "B")))
        self.assertFalse(role_can_view_user(audit_head, user(4, "EMPLOYEE", "COMPLIANCE", "A")))
        self.assertTrue(role_can_view_user(wing_head, user(5, "EMPLOYEE", "AUDIT", "A")))
        self.assertFalse(role_can_view_user(wing_head, user(6, "EMPLOYEE", "AUDIT", "B")))

    def test_dashboard_scope_is_clamped_by_role(self):
        self.assertEqual(resolve_dashboard_scope(user(1, "SUPER_ADMIN", "ICCD"), "COMPLIANCE", "RBIA Compliance"), ("COMPLIANCE", "RBIA Compliance", None))
        self.assertEqual(resolve_dashboard_scope(user(2, "ICCD_HEAD", "ICCD"), "ALL", "ALL"), (None, None, None))
        self.assertEqual(resolve_dashboard_scope(user(3, "AUDIT_HEAD", "AUDIT"), "COMPLIANCE", None), ("AUDIT", None, None))
        self.assertEqual(resolve_dashboard_scope(user(4, "WING_HEAD", "AUDIT", "IT Audit Wing"), "AUDIT", "Special Investigation Wing"), ("AUDIT", "IT Audit Wing", None))
        self.assertEqual(resolve_dashboard_scope(user(5, "EMPLOYEE", "AUDIT", "A"), "AUDIT", "A"), (None, None, 5))

    def test_task_type_and_status_contracts(self):
        self.assertEqual(TASK_TYPES_BY_DIVISION["AUDIT"], {"GENERAL", "TEAM_BASED", "INVESTIGATION"})
        self.assertEqual(TASK_TYPES_BY_DIVISION["COMPLIANCE"], {"COMPLIANCE"})
        self.assertEqual(TASK_TYPES_BY_DIVISION["MONITORING"], {"MONITORING"})
        self.assertIn("ASSIGNEE_DISABLED", VALID_TASK_STATUSES)
        self.assertIn("REOPENED", VALID_TASK_STATUSES)
        self.assertIn("COMPLETED", ALLOWED_MANUAL_TRANSITIONS["REOPENED"])
        self.assertNotIn("COMPLETED", ALLOWED_MANUAL_TRANSITIONS)

    def test_update_request_rejects_empty_content(self):
        self.assertEqual(AddUpdateRequest(content="  fieldwork note  ").content, "fieldwork note")
        with self.assertRaises(ValidationError):
            AddUpdateRequest(content="  ")


if __name__ == "__main__":
    unittest.main()
