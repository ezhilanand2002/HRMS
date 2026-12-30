"""Marshmallow validation schemas for API payloads."""
import re
from marshmallow import Schema, ValidationError, fields, pre_load, validate, validates, validates_schema

PHONE_RE = re.compile(r"^\d{10}$")
PASSWORD_KEYS = {"password", "new_password", "current_password"}


class TrimMixin:
    """Trim whitespace on all string inputs (except password fields) before validation."""

    @pre_load
    def trim_strings(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        cleaned = {}
        for k, v in data.items():
            if isinstance(v, str) and k not in PASSWORD_KEYS:
                stripped = v.strip()
                cleaned[k] = stripped
            else:
                cleaned[k] = v
        return cleaned


def _validate_phone_value(value: str | None) -> None:
    if value is None or value == "":
        return
    if not PHONE_RE.match(value):
        raise ValidationError("Phone number must be exactly 10 digits (numbers 0-9 only).")


def validate_payload(schema_cls, data: dict):
    schema = schema_cls()
    return schema.load(data or {})


class LoginSchema(TrimMixin, Schema):
    email = fields.Email(required=True, error_messages={"required": "Email is required.", "invalid": "Enter a valid email address."})
    password = fields.Str(required=True, validate=validate.Length(min=1, error="Password is required."))
    company_slug = fields.Str(allow_none=True, load_default=None)


class ForgotPasswordSchema(TrimMixin, Schema):
    email = fields.Email(required=True)


class ResetPasswordSchema(TrimMixin, Schema):
    token = fields.Str(required=True, validate=validate.Length(min=1, error="Reset token is required."))
    new_password = fields.Str(required=True, validate=validate.Length(min=8, error="Password must be at least 8 characters."))

    @validates("new_password")
    def validate_pw_not_blank(self, value, **kwargs):
        if not value or not value.strip():
            raise ValidationError("Password cannot be spaces only.")


class UserCreateSchema(TrimMixin, Schema):
    email = fields.Email(required=True)
    full_name = fields.Str(required=True, validate=validate.Length(min=2, max=150, error="Full name must be at least 2 non-space characters."))
    password = fields.Str(required=True, validate=validate.Length(min=8, error="Password must be at least 8 characters."))
    roles = fields.List(fields.Str(), load_default=["employee"])
    is_active = fields.Bool(load_default=True)

    @validates("password")
    def validate_pw_not_blank(self, value, **kwargs):
        if not value or not value.strip():
            raise ValidationError("Password cannot be spaces only.")


class DepartmentSchema(TrimMixin, Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=120, error="Department name must be at least 2 non-space characters."))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32, error="Department code must be at least 2 non-space characters."))
    description = fields.Str(allow_none=True)
    head_employee_id = fields.Int(allow_none=True)
    is_active = fields.Bool(load_default=True)


class DesignationSchema(TrimMixin, Schema):
    department_id = fields.Int(allow_none=True)
    title = fields.Str(required=True, validate=validate.Length(min=2, max=120, error="Designation title must be at least 2 non-space characters."))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32, error="Designation code must be at least 2 non-space characters."))
    level = fields.Str(allow_none=True)
    description = fields.Str(allow_none=True)
    is_active = fields.Bool(load_default=True)


class BranchSchema(TrimMixin, Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=120, error="Branch name must be at least 2 non-space characters."))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32, error="Branch code must be at least 2 non-space characters."))
    address = fields.Str(allow_none=True)
    city = fields.Str(allow_none=True)
    state = fields.Str(allow_none=True)
    country = fields.Str(allow_none=True)
    phone = fields.Str(allow_none=True)
    is_headquarters = fields.Bool(load_default=False)
    is_active = fields.Bool(load_default=True)

    @validates("phone")
    def check_phone(self, value, **kwargs):
        _validate_phone_value(value)


class EmployeeCreateSchema(TrimMixin, Schema):
    employee_code = fields.Str(allow_none=True, validate=validate.Length(max=40))
    first_name = fields.Str(required=True, validate=validate.Length(min=1, max=100, error="First name is required and cannot be spaces only."))
    last_name = fields.Str(required=True, validate=validate.Length(min=1, max=100, error="Last name is required and cannot be spaces only."))
    email = fields.Email(required=True)
    phone = fields.Str(allow_none=True)
    personal_email = fields.Email(allow_none=True)
    date_of_birth = fields.Str(allow_none=True)
    gender = fields.Str(allow_none=True)
    marital_status = fields.Str(allow_none=True)
    blood_group = fields.Str(allow_none=True)
    address = fields.Str(allow_none=True)
    city = fields.Str(allow_none=True)
    state = fields.Str(allow_none=True)
    country = fields.Str(allow_none=True)
    emergency_contact_name = fields.Str(allow_none=True)
    emergency_contact_phone = fields.Str(allow_none=True)
    emergency_contact_relation = fields.Str(allow_none=True)
    department_id = fields.Int(allow_none=True)
    designation_id = fields.Int(allow_none=True)
    branch_id = fields.Int(allow_none=True)
    reporting_manager_id = fields.Int(allow_none=True)
    joining_date = fields.Str(required=True, validate=validate.Length(min=1, error="Joining date is required."))
    confirmation_date = fields.Str(allow_none=True)
    employment_type = fields.Str(
        load_default="full_time",
        validate=validate.OneOf(["full_time", "part_time", "contract", "intern"]),
    )
    employment_status = fields.Str(
        load_default="active",
        validate=validate.OneOf(["active", "probation", "on_leave", "inactive", "terminated", "resigned"]),
    )
    work_location = fields.Str(load_default="Office")
    bank_name = fields.Str(allow_none=True)
    bank_account_number = fields.Str(allow_none=True)
    bank_ifsc_swift = fields.Str(allow_none=True)
    tax_id = fields.Str(allow_none=True)
    create_user_account = fields.Bool(load_default=True)
    password = fields.Str(allow_none=True)
    roles = fields.List(fields.Str(), load_default=["employee"])

    @pre_load
    def normalize_blank_optionals(self, data, **kwargs):
        if isinstance(data, dict):
            # Convert empty optional email/date/phone strings into None unless explicitly invalid phone
            for opt_key in ("personal_email", "date_of_birth", "confirmation_date", "employee_code"):
                if opt_key in data and isinstance(data[opt_key], str) and not data[opt_key].strip():
                    data = {**data, opt_key: None}
        return data

    @validates("phone")
    def check_phone(self, value, **kwargs):
        if value is None:
            return
        if value == "":
            raise ValidationError("Phone number cannot be blank or spaces only.")
        _validate_phone_value(value)

    @validates("emergency_contact_phone")
    def check_emergency_phone(self, value, **kwargs):
        _validate_phone_value(value)


class LeaveRequestSchema(TrimMixin, Schema):
    leave_type_id = fields.Int(required=True)
    start_date = fields.Str(required=True, validate=validate.Length(min=1, error="Start date is required."))
    end_date = fields.Str(required=True, validate=validate.Length(min=1, error="End date is required."))
    is_half_day = fields.Bool(load_default=False)
    reason = fields.Str(allow_none=True, load_default="", validate=validate.Length(max=500))

    @validates_schema
    def check_dates(self, data, **kwargs):
        if data["end_date"] < data["start_date"]:
            raise ValidationError("End date cannot be earlier than start date.", field_name="end_date")


class DemoRequestSchema(TrimMixin, Schema):
    full_name = fields.Str(
        required=True,
        validate=validate.Length(min=2, max=150, error="Full name must be at least 2 non-space characters."),
    )
    email = fields.Email(
        required=True,
        error_messages={"required": "Work email is required.", "invalid": "Enter a valid work email address."},
    )
    company_name = fields.Str(
        required=True,
        validate=validate.Length(min=2, max=180, error="Company name must be at least 2 non-space characters."),
    )
    phone = fields.Str(allow_none=True, load_default=None)
    team_size = fields.Str(allow_none=True, load_default=None, validate=validate.Length(max=40))
    preferred_date = fields.Str(allow_none=True, load_default=None, validate=validate.Length(max=64))
    notes = fields.Str(allow_none=True, load_default=None, validate=validate.Length(max=1000))
    source_button = fields.Str(allow_none=True, load_default=None, validate=validate.Length(max=80))

    @pre_load
    def normalize_optionals(self, data, **kwargs):
        if isinstance(data, dict):
            cleaned = dict(data)
            for opt_key in ("phone", "team_size", "preferred_date", "notes", "source_button"):
                if opt_key in cleaned and isinstance(cleaned[opt_key], str) and not cleaned[opt_key].strip():
                    cleaned[opt_key] = None
            return cleaned
        return data

    @validates("phone")
    def check_phone(self, value, **kwargs):
        _validate_phone_value(value)
