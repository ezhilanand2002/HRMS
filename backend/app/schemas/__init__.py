"""Marshmallow validation schemas for API payloads."""
from marshmallow import Schema, ValidationError, fields, validate, validates_schema


def validate_payload(schema_cls, data: dict):
    schema = schema_cls()
    return schema.load(data or {})


class LoginSchema(Schema):
    email = fields.Email(required=True, error_messages={"required": "Email is required.", "invalid": "Enter a valid email address."})
    password = fields.Str(required=True, validate=validate.Length(min=1, error="Password is required."))
    company_slug = fields.Str(allow_none=True, load_default=None)


class ForgotPasswordSchema(Schema):
    email = fields.Email(required=True)


class ResetPasswordSchema(Schema):
    token = fields.Str(required=True)
    new_password = fields.Str(required=True, validate=validate.Length(min=8, error="Password must be at least 8 characters."))


class UserCreateSchema(Schema):
    email = fields.Email(required=True)
    full_name = fields.Str(required=True, validate=validate.Length(min=2, max=150))
    password = fields.Str(required=True, validate=validate.Length(min=8))
    roles = fields.List(fields.Str(), load_default=["employee"])
    is_active = fields.Bool(load_default=True)


class DepartmentSchema(Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32))
    description = fields.Str(allow_none=True)
    head_employee_id = fields.Int(allow_none=True)
    is_active = fields.Bool(load_default=True)


class DesignationSchema(Schema):
    department_id = fields.Int(allow_none=True)
    title = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32))
    level = fields.Str(allow_none=True)
    description = fields.Str(allow_none=True)
    is_active = fields.Bool(load_default=True)


class BranchSchema(Schema):
    name = fields.Str(required=True, validate=validate.Length(min=2, max=120))
    code = fields.Str(required=True, validate=validate.Length(min=2, max=32))
    address = fields.Str(allow_none=True)
    city = fields.Str(allow_none=True)
    state = fields.Str(allow_none=True)
    country = fields.Str(allow_none=True)
    phone = fields.Str(allow_none=True)
    is_headquarters = fields.Bool(load_default=False)
    is_active = fields.Bool(load_default=True)


class EmployeeCreateSchema(Schema):
    employee_code = fields.Str(allow_none=True, validate=validate.Length(max=40))
    first_name = fields.Str(required=True, validate=validate.Length(min=1, max=100))
    last_name = fields.Str(required=True, validate=validate.Length(min=1, max=100))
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
    joining_date = fields.Str(required=True)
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


class LeaveRequestSchema(Schema):
    leave_type_id = fields.Int(required=True)
    start_date = fields.Str(required=True)
    end_date = fields.Str(required=True)
    is_half_day = fields.Bool(load_default=False)
    reason = fields.Str(required=True, validate=validate.Length(min=3, max=500))

    @validates_schema
    def check_dates(self, data, **kwargs):
        if data["end_date"] < data["start_date"]:
            raise ValidationError("End date cannot be earlier than start date.", field_name="end_date")
