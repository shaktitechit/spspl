"use client";

import { useEffect, useState } from "react";
import { Briefcase, Landmark, Lock, Pencil, User, X } from "lucide-react";
import { toast } from "sonner";
import { useUpdateEmployeeMutation } from "@/store/api/employeeApiSlice";
import type { AuthDepartment, Employee, Shift } from "@/types/hrms";

interface EditEmployeeModalProps {
  employee: Employee | null;
  onClose: () => void;
  workspaceId: string;
  authDepartments: AuthDepartment[];
  shifts: Shift[];
  employees: Employee[];
}

type EditTab = "core" | "personal" | "bank";

type AddressForm = {
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
};

const EMPTY_ADDRESS: AddressForm = {
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
};

const INPUT_CLASS =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60";
const LABEL_CLASS = "block text-xs font-semibold text-foreground mb-1";

function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function getRefId(val?: { _id: string } | string | null): string {
  if (!val) return "";
  return typeof val === "object" ? val._id : val;
}

export function EditEmployeeModal({
  employee,
  onClose,
  workspaceId,
  authDepartments,
  shifts,
  employees,
}: EditEmployeeModalProps) {
  const [updateEmployee, { isLoading: updating }] = useUpdateEmployeeMutation();
  const [activeTab, setActiveTab] = useState<EditTab>("core");

  const [form, setForm] = useState({
    employeeCode: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    department: "",
    designation: "",
    businessUnit: "",
    shiftId: "",
    reportingManagerId: "",
    joiningDate: "",
    employmentType: "full_time" as Employee["employmentType"],
    notes: "",
    personal: {
      dob: "",
      gender: "",
      maritalStatus: "",
      bloodGroup: "",
      personalEmail: "",
      fatherName: "",
      motherName: "",
      spouseName: "",
      physicallyChallenged: false,
      presentAddress: { ...EMPTY_ADDRESS },
      permanentAddressDetails: { ...EMPTY_ADDRESS },
    },
    emergencyContact: {
      name: "",
      relationship: "",
      phone: "",
    },
    bankDetails: {
      accountHolderName: "",
      bankName: "",
      accountNumber: "",
      ifscCode: "",
      branch: "",
      vpa: "",
    },
    statutoryIds: {
      pan: "",
      aadhaar: "",
      aadhaarEnrollmentNumber: "",
      uan: "",
      esic: "",
      pfNumber: "",
    },
  });

  useEffect(() => {
    if (!employee) return;
    setActiveTab("core");
    setForm({
      employeeCode: employee.employeeCode || "",
      firstName: employee.firstName || "",
      lastName: employee.lastName || "",
      email: employee.email || "",
      phone: employee.phone || "",
      department: employee.department || "",
      designation: employee.designation || "",
      businessUnit: employee.businessUnit || "",
      shiftId: getRefId(employee.shiftId),
      reportingManagerId: getRefId(employee.reportingManagerId),
      joiningDate: toDateInputValue(employee.joiningDate),
      employmentType: employee.employmentType || "full_time",
      notes: employee.notes || "",
      personal: {
        dob: employee.personal?.dob || "",
        gender: employee.personal?.gender || "",
        maritalStatus: employee.personal?.maritalStatus || "",
        bloodGroup: employee.personal?.bloodGroup || "",
        personalEmail: employee.personal?.personalEmail || "",
        fatherName: employee.personal?.fatherName || "",
        motherName: employee.personal?.motherName || "",
        spouseName: employee.personal?.spouseName || "",
        physicallyChallenged: Boolean(employee.personal?.physicallyChallenged),
        presentAddress: {
          ...EMPTY_ADDRESS,
          ...(employee.personal?.presentAddress || {}),
          line1:
            employee.personal?.presentAddress?.line1 ||
            employee.personal?.currentAddress ||
            "",
        },
        permanentAddressDetails: {
          ...EMPTY_ADDRESS,
          ...(employee.personal?.permanentAddressDetails || {}),
          line1:
            employee.personal?.permanentAddressDetails?.line1 ||
            employee.personal?.permanentAddress ||
            "",
        },
      },
      emergencyContact: {
        name: employee.emergencyContact?.name || "",
        relationship: employee.emergencyContact?.relationship || "",
        phone: employee.emergencyContact?.phone || "",
      },
      bankDetails: {
        accountHolderName: employee.bankDetails?.accountHolderName || "",
        bankName: employee.bankDetails?.bankName || "",
        accountNumber: employee.bankDetails?.accountNumber || "",
        ifscCode: employee.bankDetails?.ifscCode || "",
        branch: employee.bankDetails?.branch || "",
        vpa: employee.bankDetails?.vpa || "",
      },
      statutoryIds: {
        pan: employee.statutoryIds?.pan || "",
        aadhaar: employee.statutoryIds?.aadhaar || "",
        aadhaarEnrollmentNumber:
          employee.statutoryIds?.aadhaarEnrollmentNumber || "",
        uan: employee.statutoryIds?.uan || "",
        esic: employee.statutoryIds?.esic || "",
        pfNumber: employee.statutoryIds?.pfNumber || "",
      },
    });
  }, [employee]);

  useEffect(() => {
    if (!employee) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [employee, onClose]);

  if (!employee) return null;

  const isAuthLinked = Boolean(employee.userId);

  const updatePersonal = <K extends keyof typeof form.personal>(
    field: K,
    value: (typeof form.personal)[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      personal: { ...prev.personal, [field]: value },
    }));
  };

  const updateAddress = (
    target: "presentAddress" | "permanentAddressDetails",
    field: keyof AddressForm,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      personal: {
        ...prev.personal,
        [target]: {
          ...prev.personal[target],
          [field]: value,
        },
      },
    }));
  };

  const updateSection = <
    S extends "emergencyContact" | "bankDetails" | "statutoryIds"
  >(
    section: S,
    field: keyof (typeof form)[S],
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId) return;
    if (!form.employeeCode.trim() || (!isAuthLinked && !form.firstName.trim())) {
      setActiveTab("core");
      toast.error("Employee code and first name are required");
      return;
    }

    try {
      const authFields = isAuthLinked
        ? {}
        : {
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            department: form.department,
          };

      await updateEmployee({
        workspaceId,
        employeeId: employee._id,
        body: {
          employeeCode: form.employeeCode.trim().toUpperCase(),
          ...authFields,
          designation: form.designation.trim(),
          businessUnit: form.businessUnit.trim(),
          shiftId: form.shiftId || null,
          reportingManagerId: form.reportingManagerId || null,
          joiningDate: form.joiningDate || undefined,
          employmentType: form.employmentType,
          notes: form.notes.trim(),
          personal: form.personal,
          emergencyContact: form.emergencyContact,
          bankDetails: form.bankDetails,
          statutoryIds: form.statutoryIds,
        },
      }).unwrap();
      toast.success("Employee updated");
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { data?: { message?: string } })?.data?.message ||
        "Failed to update employee";
      toast.error(msg);
    }
  };

  const managerOptions = employees.filter((e) => e._id !== employee._id);

  const tabs: { id: EditTab; label: string; icon: typeof Briefcase }[] = [
    { id: "core", label: "Core & Work", icon: Briefcase },
    { id: "personal", label: "Personal & Address", icon: User },
    { id: "bank", label: "Bank & Statutory IDs", icon: Landmark },
  ];

  const renderAddressBlock = (
    title: string,
    target: "presentAddress" | "permanentAddressDetails"
  ) => {
    const addr = form.personal[target];
    return (
      <div className="space-y-3 border-t border-border pt-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
          {title}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={LABEL_CLASS}>Address Line 1</label>
            <input
              type="text"
              value={addr.line1}
              onChange={(e) => updateAddress(target, "line1", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>Address Line 2</label>
            <input
              type="text"
              value={addr.line2}
              onChange={(e) => updateAddress(target, "line2", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>City</label>
            <input
              type="text"
              value={addr.city}
              onChange={(e) => updateAddress(target, "city", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>State</label>
            <input
              type="text"
              value={addr.state}
              onChange={(e) => updateAddress(target, "state", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className={LABEL_CLASS}>PinCode</label>
            <input
              type="text"
              value={addr.postalCode}
              onChange={(e) => updateAddress(target, "postalCode", e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Pencil className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Edit Employee — {employee.firstName} {employee.lastName}
              </h2>
              <p className="text-[11px] text-muted">
                {employee.employeeCode} • Update work details, status, salary, personal info,
                addresses, bank & statutory IDs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-border px-6 pt-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {activeTab === "core" && (
              <div className="space-y-5">
                {isAuthLinked && (
                  <div className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-[11px] text-foreground">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>
                      Name, Official Mail, Staff Phone, and Department are synced from{" "}
                      <span className="font-semibold">Auth Service</span> and cannot be
                      modified here.
                    </span>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className={LABEL_CLASS}>Staff ID (Employee Code) *</label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={form.employeeCode}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          employeeCode: e.target.value.toUpperCase(),
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>First Name *</label>
                    <input
                      type="text"
                      required={!isAuthLinked}
                      disabled={isAuthLinked}
                      maxLength={80}
                      value={form.firstName}
                      onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Last Name</label>
                    <input
                      type="text"
                      disabled={isAuthLinked}
                      maxLength={80}
                      value={form.lastName}
                      onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Official Mail I&apos;D</label>
                    <input
                      type="email"
                      disabled={isAuthLinked}
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Staff Phone</label>
                    <input
                      type="text"
                      disabled={isAuthLinked}
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Department</label>
                    <select
                      disabled={isAuthLinked}
                      value={form.department}
                      onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                      className={INPUT_CLASS}
                    >
                      <option value="">Unassigned</option>
                      {authDepartments.map((d) => (
                        <option key={d._id} value={d.code}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Designation</label>
                    <input
                      type="text"
                      value={form.designation}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, designation: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Businesses (L0)</label>
                    <input
                      type="text"
                      value={form.businessUnit}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, businessUnit: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Shift</label>
                    <select
                      value={form.shiftId}
                      onChange={(e) => setForm((f) => ({ ...f, shiftId: e.target.value }))}
                      className={INPUT_CLASS}
                    >
                      <option value="">Default</option>
                      {shifts.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} ({s.startTime}-{s.endTime})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Reporting Manager</label>
                    <select
                      value={form.reportingManagerId}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, reportingManagerId: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="">None</option>
                      {managerOptions.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.firstName} {m.lastName} ({m.employeeCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Date of Joining</label>
                    <input
                      type="date"
                      value={form.joiningDate}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, joiningDate: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Staff Type</label>
                    <select
                      value={form.employmentType}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          employmentType: e.target.value as Employee["employmentType"],
                        }))
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="full_time">Full Time</option>
                      <option value="part_time">Part Time</option>
                      <option value="contract">Contract</option>
                      <option value="intern">Intern</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Optional internal notes"
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {activeTab === "personal" && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Personal & Family Information
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>Staff Email (Personal)</label>
                      <input
                        type="email"
                        value={form.personal.personalEmail}
                        onChange={(e) =>
                          updatePersonal("personalEmail", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Date of Birth</label>
                      <input
                        type="date"
                        value={form.personal.dob}
                        onChange={(e) => updatePersonal("dob", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Gender</label>
                      <select
                        value={form.personal.gender}
                        onChange={(e) => updatePersonal("gender", e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="">Select</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Blood Group</label>
                      <input
                        type="text"
                        placeholder="e.g. O+"
                        value={form.personal.bloodGroup}
                        onChange={(e) => updatePersonal("bloodGroup", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Marital Status</label>
                      <select
                        value={form.personal.maritalStatus}
                        onChange={(e) =>
                          updatePersonal("maritalStatus", e.target.value)
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="">Select</option>
                        <option value="single">Single</option>
                        <option value="married">Married</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Physically Challenged</label>
                      <select
                        value={form.personal.physicallyChallenged ? "yes" : "no"}
                        onChange={(e) =>
                          updatePersonal("physicallyChallenged", e.target.value === "yes")
                        }
                        className={INPUT_CLASS}
                      >
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                      </select>
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Father Name</label>
                      <input
                        type="text"
                        value={form.personal.fatherName}
                        onChange={(e) => updatePersonal("fatherName", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Mother Name</label>
                      <input
                        type="text"
                        value={form.personal.motherName}
                        onChange={(e) => updatePersonal("motherName", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Spouse Name</label>
                      <input
                        type="text"
                        value={form.personal.spouseName}
                        onChange={(e) => updatePersonal("spouseName", e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {renderAddressBlock("Present Address", "presentAddress")}
                {renderAddressBlock("Permanent Address", "permanentAddressDetails")}

                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Emergency Contact
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>Contact Name</label>
                      <input
                        type="text"
                        value={form.emergencyContact.name}
                        onChange={(e) =>
                          updateSection("emergencyContact", "name", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Relationship</label>
                      <input
                        type="text"
                        placeholder="e.g. Spouse, Parent"
                        value={form.emergencyContact.relationship}
                        onChange={(e) =>
                          updateSection("emergencyContact", "relationship", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Phone</label>
                      <input
                        type="text"
                        value={form.emergencyContact.phone}
                        onChange={(e) =>
                          updateSection("emergencyContact", "phone", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "bank" && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Bank Details
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>Bank Account Name</label>
                      <input
                        type="text"
                        value={form.bankDetails.accountHolderName}
                        onChange={(e) =>
                          updateSection("bankDetails", "accountHolderName", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Bank Name</label>
                      <input
                        type="text"
                        value={form.bankDetails.bankName}
                        onChange={(e) =>
                          updateSection("bankDetails", "bankName", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Bank Account Number</label>
                      <input
                        type="text"
                        value={form.bankDetails.accountNumber}
                        onChange={(e) =>
                          updateSection("bankDetails", "accountNumber", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Bank IFSC Code</label>
                      <input
                        type="text"
                        value={form.bankDetails.ifscCode}
                        onChange={(e) =>
                          updateSection(
                            "bankDetails",
                            "ifscCode",
                            e.target.value.toUpperCase()
                          )
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>VPA (UPI ID)</label>
                      <input
                        type="text"
                        placeholder="name@upi"
                        value={form.bankDetails.vpa}
                        onChange={(e) =>
                          updateSection("bankDetails", "vpa", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Branch</label>
                      <input
                        type="text"
                        value={form.bankDetails.branch}
                        onChange={(e) =>
                          updateSection("bankDetails", "branch", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Statutory IDs
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className={LABEL_CLASS}>UAN Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.uan}
                        onChange={(e) =>
                          updateSection("statutoryIds", "uan", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Aadhar Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.aadhaar}
                        onChange={(e) =>
                          updateSection("statutoryIds", "aadhaar", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Aadhar Enrollment Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.aadhaarEnrollmentNumber}
                        onChange={(e) =>
                          updateSection(
                            "statutoryIds",
                            "aadhaarEnrollmentNumber",
                            e.target.value
                          )
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Pan Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.pan}
                        onChange={(e) =>
                          updateSection(
                            "statutoryIds",
                            "pan",
                            e.target.value.toUpperCase()
                          )
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>ESI Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.esic}
                        onChange={(e) =>
                          updateSection("statutoryIds", "esic", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>PF Number</label>
                      <input
                        type="text"
                        value={form.statutoryIds.pfNumber}
                        onChange={(e) =>
                          updateSection("statutoryIds", "pfNumber", e.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-border px-6 py-4">
            <span className="text-[11px] text-muted">
              * Staff ID and First Name are required
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updating}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60 transition cursor-pointer"
              >
                {updating ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
