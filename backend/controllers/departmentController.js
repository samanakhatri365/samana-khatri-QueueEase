import Department from "../models/Department.js";
import User from "../models/User.js";
import Token from "../models/Token.js";

// Get all active departments
export const getDepartments = async (req, res) => {
  try {
    const departments = await Department.find({ isActive: true }).sort({ name: 1 });
    res.json({ departments });
  } catch (error) {
    console.error("Get departments error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Create a new department (admin only)
export const createDepartment = async (req, res) => {
  try {
    const { name, code, description, price } = req.body;
    
    if (!name || !code) {
      return res.status(400).json({ message: "Name and code are required" });
    }

    const existing = await Department.findOne({ 
      $or: [{ name }, { code: code.toUpperCase() }] 
    });
    
    if (existing) {
      return res.status(409).json({ message: "Department already exists" });
    }

    const department = await Department.create({
      name,
      code: code.toUpperCase(),
      description,
      price: price != null ? Number(price) : 450
    });

    res.status(201).json({ department });
  } catch (error) {
    console.error("Create department error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Update department details (admin only)
export const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description, price } = req.body;

    const department = await Department.findById(id);
    if (!department || !department.isActive) {
      return res.status(404).json({ message: "Department not found" });
    }

    if (typeof name === "string" && name.trim()) {
      department.name = name.trim();
    }

    if (typeof code === "string" && code.trim()) {
      const normalizedCode = code.trim().toUpperCase();
      const duplicateCode = await Department.findOne({ _id: { $ne: id }, code: normalizedCode });
      if (duplicateCode) {
        return res.status(409).json({ message: "Department code already exists" });
      }
      department.code = normalizedCode;
    }

    if (typeof description === "string") {
      department.description = description.trim();
    }

    if (price != null) {
      const parsedPrice = Number(price);
      if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({ message: "Price must be a valid non-negative number" });
      }
      department.price = parsedPrice;
    }

    const duplicateName = await Department.findOne({
      _id: { $ne: id },
      name: department.name
    });

    if (duplicateName) {
      return res.status(409).json({ message: "Department name already exists" });
    }

    await department.save();
    res.json({ message: "Department updated successfully", department });
  } catch (error) {
    console.error("Update department error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Remove department (soft delete)
export const deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;

    const department = await Department.findById(id);
    if (!department || !department.isActive) {
      return res.status(404).json({ message: "Department not found" });
    }

    const activeQueueCount = await Token.countDocuments({
      department: id,
      status: { $in: ["waiting", "serving"] }
    });

    if (activeQueueCount > 0) {
      return res.status(409).json({
        message: "Cannot remove department while active tokens exist"
      });
    }

    department.isActive = false;
    await department.save();

    // Keep staff accounts, just clear stale assignment.
    await User.updateMany({ departmentId: id }, { $unset: { departmentId: "" } });

    res.json({ message: "Department removed successfully" });
  } catch (error) {
    console.error("Delete department error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Reset department queue (admin only)
export const resetDepartmentQueue = async (req, res) => {
  try {
    const { id } = req.params;
    
    const department = await Department.findByIdAndUpdate(
      id,
      { currentToken: 0, nowServing: 0 },
      { new: true }
    );

    if (!department) {
      return res.status(404).json({ message: "Department not found" });
    }

    res.json({ department, message: "Queue reset successfully" });
  } catch (error) {
    console.error("Reset queue error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Seed initial departments
export const seedDepartments = async (req, res) => {
  try {
    const defaultDepts = [
      { name: "General OPD", code: "OPD", description: "General Outpatient Department", price: 450 },
      { name: "Dental", code: "DNT", description: "Dental Care Unit", price: 450 },
      { name: "Eye Care", code: "EYE", description: "Ophthalmology Department", price: 450 },
      { name: "Cardiology", code: "CRD", description: "Heart & Cardiovascular", price: 450 },
      { name: "Orthopedics", code: "ORT", description: "Bone & Joint Care", price: 450 },
      { name: "Pediatrics", code: "PED", description: "Child Healthcare", price: 450 }
    ];

    for (const dept of defaultDepts) {
      await Department.findOneAndUpdate(
        { code: dept.code },
        dept,
        { upsert: true, new: true }
      );
    }

    const departments = await Department.find({ isActive: true });
    res.json({ message: "Departments seeded", departments });
  } catch (error) {
    console.error("Seed departments error:", error);
    res.status(500).json({ message: "Server error" });
  }
};
