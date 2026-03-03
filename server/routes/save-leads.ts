import { RequestHandler } from "express";
import fs from "fs";
import path from "path";

interface Lead {
  name: string;
  industry: string;
  location: string;
  email: string;
  phone: string;
  website: string;
}

// Get the path to the leads.csv file
function getLeadsFilePath(): string {
  // Try to find the leads.csv file in different possible locations
  const possiblePaths = [
    path.join(process.cwd(), "public", "leads.csv"),
    path.join(process.cwd(), "dist", "spa", "leads.csv"),
    path.join(__dirname, "..", "..", "public", "leads.csv"),
  ];

  for (const filePath of possiblePaths) {
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }

  // Default to the development path
  return path.join(process.cwd(), "public", "leads.csv");
}

// Load leads from CSV file
function loadLeadsFromFile(filePath: string): Lead[] {
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.trim().split("\n");

    if (lines.length < 2) {
      return [];
    }

    const leads: Lead[] = [];
    const validLines = lines.slice(1).filter((line) => line.trim());

    for (const line of validLines) {
      const values: string[] = [];
      let current = "";
      let inQuotes = false;

      // Parse CSV line with quote handling
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          values.push(current.replace(/^"|"$/g, "").trim());
          current = "";
        } else {
          current += char;
        }
      }
      values.push(current.replace(/^"|"$/g, "").trim());

      if (values.length >= 6) {
        const [name, industry, location, email, phone, website] =
          values.slice(0, 6);

        if (name) {
          leads.push({
            name,
            industry,
            location,
            email,
            phone,
            website,
          });
        }
      }
    }

    return leads;
  } catch (error) {
    console.error("Error loading leads from file:", error);
    return [];
  }
}

// Check if a lead already exists in the CSV (duplicate detection)
function isDuplicateLead(newLead: Lead, existingLeads: Lead[]): boolean {
  return existingLeads.some(
    (existingLead) =>
      existingLead.name.toLowerCase() === newLead.name.toLowerCase() &&
      existingLead.email.toLowerCase() === newLead.email.toLowerCase() &&
      existingLead.phone === newLead.phone,
  );
}

// Escape CSV values that contain commas or quotes
function escapeCSVValue(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// Save leads to CSV file
function saveLeadsToFile(filePath: string, leads: Lead[]): boolean {
  try {
    let csv = "Name,Industry,Location,Email,Phone,Website\n";

    for (const lead of leads) {
      const row = [
        escapeCSVValue(lead.name),
        escapeCSVValue(lead.industry),
        escapeCSVValue(lead.location),
        escapeCSVValue(lead.email),
        escapeCSVValue(lead.phone),
        escapeCSVValue(lead.website),
      ].join(",");

      csv += row + "\n";
    }

    fs.writeFileSync(filePath, csv, "utf-8");
    return true;
  } catch (error) {
    console.error("Error saving leads to file:", error);
    return false;
  }
}

export const handleSaveLeads: RequestHandler = (req, res) => {
  try {
    const { leads: newLeads } = req.body;

    if (!Array.isArray(newLeads) || newLeads.length === 0) {
      return res.status(400).json({ error: "No leads provided" });
    }

    // Get the path to the CSV file
    const csvPath = getLeadsFilePath();

    // Load existing leads from the CSV file
    const existingLeads = loadLeadsFromFile(csvPath);

    // Filter out duplicate leads
    const leadsToSave = newLeads.filter(
      (lead: Lead) => !isDuplicateLead(lead, existingLeads),
    );

    if (leadsToSave.length === 0) {
      return res.json({
        success: true,
        saved: 0,
        duplicates: newLeads.length,
        message: "All leads were duplicates and were not saved",
      });
    }

    // Combine existing and new leads
    const allLeads = [...existingLeads, ...leadsToSave];

    // Save to file
    const saved = saveLeadsToFile(csvPath, allLeads);

    if (!saved) {
      return res.status(500).json({
        error: "Failed to save leads to file",
      });
    }

    res.json({
      success: true,
      saved: leadsToSave.length,
      duplicates: newLeads.length - leadsToSave.length,
      message: `Successfully saved ${leadsToSave.length} new leads`,
    });
  } catch (error) {
    console.error("Error in handleSaveLeads:", error);
    res.status(500).json({
      error: "Internal server error",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
