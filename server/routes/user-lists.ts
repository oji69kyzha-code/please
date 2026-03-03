import { RequestHandler } from "express";
import fs from "fs";
import path from "path";

interface Lead {
  id: number;
  name: string;
  industry: string;
  location: string;
  email: string;
  phone: string;
  website: string;
  emailUnlocked: boolean;
  phoneUnlocked: boolean;
  isImported?: boolean;
  createdAt?: number;
  source?: "csv" | "imported" | "ai-generated";
}

interface SavedList {
  id: string;
  name: string;
  leads: Lead[];
  createdAt: number;
}

// Get user data directory
function getUserDataDir(userId: string): string {
  return path.join(process.cwd(), "data", "users", userId);
}

// Get user lists file path
function getUserListsPath(userId: string): string {
  return path.join(getUserDataDir(userId), "lists.json");
}

// Ensure user directory exists
function ensureUserDir(userId: string): void {
  const dir = getUserDataDir(userId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Load user's lists from file
function loadUserLists(userId: string): SavedList[] {
  try {
    const listPath = getUserListsPath(userId);
    if (!fs.existsSync(listPath)) {
      return [];
    }
    const content = fs.readFileSync(listPath, "utf-8");
    return JSON.parse(content);
  } catch (error) {
    console.error("Error loading user lists:", error);
    return [];
  }
}

// Save user's lists to file
function saveUserLists(userId: string, lists: SavedList[]): void {
  try {
    ensureUserDir(userId);
    const listPath = getUserListsPath(userId);
    fs.writeFileSync(listPath, JSON.stringify(lists, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving user lists:", error);
    throw error;
  }
}

// Get user's lists
export const handleGetUserLists: RequestHandler = (req, res) => {
  try {
    const { userId } = req.query;

    if (!userId || typeof userId !== "string") {
      return res.status(400).json({ error: "User ID is required" });
    }

    const lists = loadUserLists(userId);
    res.json({ lists });
  } catch (error) {
    console.error("Error in handleGetUserLists:", error);
    res.status(500).json({
      error: "Failed to load user lists",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Save or update user's lists
export const handleSaveUserLists: RequestHandler = (req, res) => {
  try {
    const { userId, lists } = req.body;

    if (!userId || typeof userId !== "string") {
      return res.status(400).json({ error: "User ID is required" });
    }

    if (!Array.isArray(lists)) {
      return res.status(400).json({ error: "Lists must be an array" });
    }

    saveUserLists(userId, lists);

    res.json({
      success: true,
      message: `Lists saved for user ${userId}`,
      count: lists.length,
    });
  } catch (error) {
    console.error("Error in handleSaveUserLists:", error);
    res.status(500).json({
      error: "Failed to save user lists",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Add or update a single list
export const handleUpsertList: RequestHandler = (req, res) => {
  try {
    const { userId, list } = req.body;

    if (!userId || typeof userId !== "string") {
      return res.status(400).json({ error: "User ID is required" });
    }

    if (!list || typeof list !== "object") {
      return res.status(400).json({ error: "List data is required" });
    }

    const lists = loadUserLists(userId);

    // Find and update existing list or add new one
    const existingIndex = lists.findIndex((l) => l.id === list.id);
    if (existingIndex >= 0) {
      lists[existingIndex] = list;
    } else {
      lists.push(list);
    }

    saveUserLists(userId, lists);

    res.json({
      success: true,
      message: existingIndex >= 0 ? "List updated" : "List created",
      list,
    });
  } catch (error) {
    console.error("Error in handleUpsertList:", error);
    res.status(500).json({
      error: "Failed to save list",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Delete a list
export const handleDeleteList: RequestHandler = (req, res) => {
  try {
    const { userId, listId } = req.body;

    if (!userId || typeof userId !== "string") {
      return res.status(400).json({ error: "User ID is required" });
    }

    if (!listId || typeof listId !== "string") {
      return res.status(400).json({ error: "List ID is required" });
    }

    const lists = loadUserLists(userId);
    const filteredLists = lists.filter((l) => l.id !== listId);

    if (filteredLists.length === lists.length) {
      return res.status(404).json({ error: "List not found" });
    }

    saveUserLists(userId, filteredLists);

    res.json({
      success: true,
      message: "List deleted successfully",
    });
  } catch (error) {
    console.error("Error in handleDeleteList:", error);
    res.status(500).json({
      error: "Failed to delete list",
      details: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
