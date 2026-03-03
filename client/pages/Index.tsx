import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Menu,
  X,
  Settings,
  ArrowUp,
  ArrowDown,
  Send,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Edit,
  MessageSquare,
} from "lucide-react";
import { useLeadsSelection } from "@/hooks/useLeadsSelection";
import { loadLeadsFromCSV } from "@/lib/csvParser";
import { WhatsAppModal } from "@/components/WhatsAppModal";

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

interface Filter {
  countries: string[];
  industries: string[];
  tags: string[];
}

interface SavedFilter {
  id: string;
  name: string;
  filters: Filter;
  createdAt: number;
}

const INDUSTRIES = [
  "Administrative Services",
  "Advertising",
  "Aerospace",
  "Agriculture",
  "Airlines",
  "Amusement & Recreation",
  "Banking",
  "Business Services",
  "Chemicals",
  "Construction",
  "Consumer Discretionary",
  "Consumer Services",
  "Creative Industries",
  "Education",
  "Energy",
  "Entertainment",
  "Environment",
  "Fashion",
  "Fishing",
  "Food",
  "Manufacturing",
  "Forestry",
  "Healthcare",
  "Heavy Industry",
  "Hotels",
  "Industrial Manufacturing",
  "Information Technology",
  "Infrastructure",
  "Insurance",
  "Life Sciences",
  "Logistics",
  "Marketing Services",
  "Materials",
  "Media",
  "Mining",
  "Professional Services",
  "Publishing",
  "Real Estate",
  "Restaurants",
  "Retail",
  "Science & Technology",
  "Social Services",
  "Space",
  "Sports & Leisure",
  "Telecom",
  "Textiles",
  "Tourism",
  "Transportation",
  "Utilities",
  "Waste Management",
  "Water",
  "Wholesale",
  "Cultural Industries",
];

const COUNTRIES = [
  "United States",
  "Canada",
  "UK",
  "Australia",
  "Sweden",
  "Mexico",
  "India",
  "Japan",
  "Germany",
  "France",
  "Netherlands",
  "Spain",
  "Singapore",
  "Hong Kong",
  "South Korea",
  "Thailand",
  "Philippines",
  "Indonesia",
  "Vietnam",
  "Pakistan",
  "Bangladesh",
  "Nigeria",
  "Egypt",
];

const FIRST_NAMES = [
  "James",
  "Mary",
  "Robert",
  "Patricia",
  "Michael",
  "Jennifer",
  "William",
  "Linda",
  "David",
  "Barbara",
  "Richard",
  "Susan",
  "Joseph",
  "Jessica",
  "Thomas",
  "Sarah",
  "Charles",
  "Karen",
  "Christopher",
  "Nancy",
];

const LAST_NAMES = [
  "Smith",
  "Johnson",
  "Williams",
  "Brown",
  "Jones",
  "Garcia",
  "Miller",
  "Davis",
  "Rodriguez",
  "Martinez",
  "Hernandez",
  "Lopez",
  "Gonzalez",
  "Wilson",
  "Anderson",
  "Thomas",
  "Taylor",
  "Moore",
  "Jackson",
  "Martin",
];

// CSV file path for leads data (stored in public folder)
const LEADS_CSV_URL = "/leads.csv";

export default function Index() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  // Selection state
  const selection = useLeadsSelection();

  // Handle logout
  const handleLogout = async () => {
    try {
      await signOut();
      navigate("/login");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Logout failed";
      toast.error(message);
    }
  };

  // Core data state - SINGLE SOURCE OF TRUTH
  const [allLeads, setAllLeads] = useState<Lead[]>([]);
  const [displayedLeads, setDisplayedLeads] = useState<Lead[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(true);
  const [credits, setCredits] = useState(200);
  const [savedLists, setSavedLists] = useState<SavedList[]>([]);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const pageSize = 10;

  // Chat state
  const [chatMessages, setChatMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([{ role: "assistant", content: "Need any help? Start chat now..." }]);
  const [aiPrompt, setAiPrompt] = useState("");

  // Modal states
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [listModalOpen, setListModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [aiChatOpen, setAiChatOpen] = useState(false);
  const [listNameInput, setListNameInput] = useState("");
  const [filterNameInput, setFilterNameInput] = useState("");
  const [filterCountries, setFilterCountries] = useState<string[]>([]);
  const [filterIndustries, setFilterIndustries] = useState<string[]>([]);
  const [filterTags, setFilterTags] = useState<string[]>([]);
  const [filterTagInput, setFilterTagInput] = useState("");
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingFilterId, setEditingFilterId] = useState<string | null>(null);

  // Import progress state
  const [importProgress, setImportProgress] = useState(0);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [totalImportLeads, setTotalImportLeads] = useState(0);
  const [viewMode, setViewMode] = useState<"all" | "imported">("all");
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);

  // Check for payment success in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentSuccess = params.get("payment_success");
    const creditsParam = params.get("credits");

    if (paymentSuccess === "true" && creditsParam) {
      const credits = parseInt(creditsParam, 10);
      if (!isNaN(credits)) {
        setCredits((prev) => prev + credits);
        toast.success(`Successfully added ${credits} credits to your account!`);
        // Clean up URL
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }

    const paymentCancelled = params.get("payment_cancelled");
    if (paymentCancelled === "true") {
      toast.info("Payment was cancelled");
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Load leads from CSV file on component mount
  useEffect(() => {
    const loadLeads = async () => {
      try {
        const leads = await loadLeadsFromCSV(LEADS_CSV_URL);
        if (leads.length > 0) {
          setAllLeads(leads);
          setDisplayedLeads(leads);
        } else {
          console.warn("No leads loaded from CSV file");
        }
      } catch (error) {
        console.error("Failed to load leads from CSV:", error);
      } finally {
        setIsLoadingLeads(false);
      }
    };

    loadLeads();
  }, []);

  // Load user's saved lists from server
  useEffect(() => {
    const loadUserLists = async () => {
      if (!user?.id) return;

      try {
        const response = await fetch(
          `/api/user/lists?userId=${encodeURIComponent(user.id)}`
        );
        if (response.ok) {
          const data = await response.json();
          setSavedLists(data.lists || []);
        }
      } catch (error) {
        console.error("Failed to load user lists:", error);
      }
    };

    loadUserLists();
  }, [user?.id]);

  // Load state from localStorage (for filters and credits, user-specific lists come from server)
  useEffect(() => {
    const saved = localStorage.getItem("leads-app-state");
    if (saved) {
      try {
        const state = JSON.parse(saved);
        // Don't load savedLists from localStorage - they come from server now
        if (state.savedFilters) setSavedFilters(state.savedFilters);
        if (state.credits) setCredits(state.credits);
      } catch (e) {
        console.error("Failed to load state", e);
      }
    }
  }, []);

  // Save state to localStorage (only save filters and credits, savedLists are now server-persisted)
  useEffect(() => {
    try {
      localStorage.setItem(
        "leads-app-state",
        JSON.stringify({
          savedFilters,
          credits,
        }),
      );
    } catch (e) {
      // Silently fail if localStorage quota exceeded
      console.warn("Failed to save state to localStorage:", e);
    }
  }, [savedFilters, credits]);

  // Filter and sort leads
  const filteredLeads = displayedLeads.filter((lead) => {
    const matchesSearch =
      search === "" ||
      lead.name.toLowerCase().includes(search.toLowerCase()) ||
      lead.location.toLowerCase().includes(search.toLowerCase()) ||
      lead.industry.toLowerCase().includes(search.toLowerCase());

    const matchesViewMode =
      viewMode === "all" || (viewMode === "imported" && lead.isImported);

    return matchesSearch && matchesViewMode;
  });

  const sortedLeads = [...filteredLeads].sort((a, b) => {
    // Sort by createdAt first (newest first) to show AI-generated leads at the top
    const aTime = a.createdAt ?? 0;
    const bTime = b.createdAt ?? 0;
    if (aTime !== bTime) {
      return bTime - aTime; // Newest first
    }
    // If createdAt is the same, sort by name
    if (sortOrder === "asc") {
      return a.name.localeCompare(b.name);
    }
    return b.name.localeCompare(a.name);
  });

  // Pagination
  const start = (currentPage - 1) * pageSize;
  const end = start + pageSize;
  const paginatedLeads = sortedLeads.slice(start, end);
  const totalPages = Math.ceil(sortedLeads.length / pageSize);

  // Selection helpers
  const selectedCount = selection.getSelectedCount();
  const allCurrentPageSelected =
    paginatedLeads.length > 0 &&
    paginatedLeads.every((l) => selection.isSelected(l.id));

  // Handle unlock with credit deduction
  const handleUnlockEmail = (leadId: number) => {
    if (credits < 1) {
      toast.error("Not enough credits to unlock email");
      return;
    }
    setAllLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, emailUnlocked: true } : lead,
      ),
    );
    setDisplayedLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, emailUnlocked: true } : lead,
      ),
    );
    setCredits((prev) => prev - 1);
    toast.success("Email unlocked (–1 credit)");
  };

  const handleUnlockPhone = (leadId: number) => {
    if (credits < 2) {
      toast.error("Not enough credits to unlock phone");
      return;
    }
    setAllLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, phoneUnlocked: true } : lead,
      ),
    );
    setDisplayedLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId ? { ...lead, phoneUnlocked: true } : lead,
      ),
    );
    setCredits((prev) => prev - 2);
    toast.success("Phone unlocked (–2 credits)");
  };

  // AI generation
  const handleSendMessage = async () => {
    if (!aiPrompt.trim()) return;

    setChatMessages((prev) => [...prev, { role: "user", content: aiPrompt }]);

    if (credits < 5) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Not enough credits to generate leads. You need 5 credits.",
        },
      ]);
    } else {
      let maxId = Math.max(...allLeads.map((l) => l.id), 0);
      const now = Date.now();
      const newLeads = Array.from({ length: 10 }, (_, i) => ({
        id: maxId + i + 1,
        name: `${FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)]}`,
        industry: INDUSTRIES[Math.floor(Math.random() * INDUSTRIES.length)],
        location: COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)],
        email: `lead${Math.random().toString(36).substring(7)}@example.com`,
        phone: `(${Math.floor(Math.random() * 900) + 100}) 555-${Math.floor(
          Math.random() * 10000,
        )
          .toString()
          .padStart(4, "0")}`,
        website: `example${Math.random().toString(36).substring(7)}.com`,
        emailUnlocked: false,
        phoneUnlocked: false,
        createdAt: now + i,
        source: "ai-generated" as const,
      }));

      // Add new leads at the beginning (most recent first)
      setAllLeads((prev) => [...newLeads, ...prev]);
      setDisplayedLeads((prev) => [...newLeads, ...prev]);
      setCredits((prev) => prev - 5);
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "✅ Generated 10 new leads for you! (–5 credits)\n\nSaving to database...",
        },
      ]);
      toast.success("10 new leads generated (–5 credits)");

      // Save to server CSV (without waiting - fire and forget with error handling)
      try {
        const leadsToSave = newLeads.map((lead) => ({
          name: lead.name,
          industry: lead.industry,
          location: lead.location,
          email: lead.email,
          phone: lead.phone,
          website: lead.website,
        }));

        const response = await fetch("/api/leads/save", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ leads: leadsToSave }),
        });

        const result = await response.json();

        if (response.ok) {
          setChatMessages((prev) => [
            ...prev.slice(0, -1),
            {
              role: "assistant",
              content: `✅ Generated 10 new leads for you! (–5 credits)\n\n${result.message}${result.duplicates > 0 ? `\n(${result.duplicates} duplicates were skipped)` : ""}`,
            },
          ]);
        } else {
          console.error("Failed to save leads:", result);
        }
      } catch (error) {
        console.error("Error saving leads to server:", error);
      }
    }

    setAiPrompt("");
  };

  // Buy credits handler
  const handleBuyCredits = async (creditsAmount: number, priceUsd: number) => {
    if (!user?.id) {
      toast.error("User ID not found");
      return;
    }

    try {
      toast.info(`Processing payment for ${creditsAmount} credits...`);

      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          creditsAmount,
          priceUsd,
          userId: user.id,
        }),
      });

      // Check if response is ok first
      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorMessage = "Failed to create payment session";

        if (contentType?.includes("application/json")) {
          try {
            const data = await response.json();
            errorMessage = data.error || errorMessage;
          } catch {
            errorMessage = `Server error (${response.status})`;
          }
        } else {
          errorMessage = `Server error (${response.status})`;
        }

        toast.error(errorMessage);
        console.error("Payment error response:", response.status, errorMessage);
        return;
      }

      // Try to parse response as JSON
      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        console.error("Failed to parse response as JSON:", parseError);
        toast.error(
          "Invalid response from server. Please check console for details."
        );
        return;
      }

      if (data.url) {
        // Redirect to Stripe checkout
        window.location.href = data.url;
      } else if (data.error) {
        toast.error(data.error);
      } else {
        toast.error("Failed to get checkout URL");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Payment failed";
      toast.error(message);
      console.error("Error buying credits:", error);
    }
  };

  // List management
  const handleAddOrUpdateList = async () => {
    if (!listNameInput.trim()) {
      toast.error("Please enter a list name");
      return;
    }
    if (selectedCount === 0) {
      toast.error("Please select at least one lead");
      return;
    }

    if (!user?.id) {
      toast.error("User ID not found");
      return;
    }

    const selectedLeads = allLeads.filter((l) => selection.isSelected(l.id));

    try {
      if (editingListId) {
        // Update existing list
        const updatedList: SavedList = {
          id: editingListId,
          name: listNameInput,
          leads: selectedLeads,
          createdAt: Date.now(),
        };

        // Update state
        setSavedLists((prev) =>
          prev.map((list) =>
            list.id === editingListId ? updatedList : list
          )
        );

        // Save to server
        await fetch("/api/user/lists/upsert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, list: updatedList }),
        });

        toast.success("List updated");
        setEditingListId(null);
      } else {
        // Create new list
        const newList: SavedList = {
          id: Date.now().toString(),
          name: listNameInput,
          leads: selectedLeads,
          createdAt: Date.now(),
        };

        // Update state
        setSavedLists((prev) => [...prev, newList]);

        // Save to server
        await fetch("/api/user/lists/upsert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.id, list: newList }),
        });

        toast.success("List saved");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to save list";
      toast.error(message);
      console.error("Error saving list:", error);
    }

    setListNameInput("");
    selection.clear();
    setListModalOpen(false);
  };

  const handleClickList = (listId: string) => {
    const list = savedLists.find((l) => l.id === listId);
    if (list) {
      setActiveListId(listId);
      setActiveFilterId(null);
      setDisplayedLeads(list.leads);
      setCurrentPage(1);
      selection.clear();
    }
  };

  const handleDeleteList = async (listId: string) => {
    if (!user?.email) {
      toast.error("User email not found");
      return;
    }

    try {
      // Update state
      setSavedLists((prev) => prev.filter((l) => l.id !== listId));
      if (activeListId === listId) {
        setActiveListId(null);
        setDisplayedLeads([]);
      }

      // Delete from server
      await fetch("/api/user/lists/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, listId }),
      });

      toast.success("List deleted");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete list";
      toast.error(message);
      console.error("Error deleting list:", error);
    }
  };

  const handleEditList = (listId: string) => {
    const list = savedLists.find((l) => l.id === listId);
    if (list) {
      setEditingListId(listId);
      setListNameInput(list.name);
      setListModalOpen(true);
    }
  };

  // Filter management
  const handleAddOrUpdateFilter = () => {
    if (
      filterCountries.length === 0 &&
      filterIndustries.length === 0 &&
      filterTags.length === 0
    ) {
      toast.error("Please select at least one filter criterion");
      return;
    }

    const filtered = allLeads.filter((lead) => {
      const matchesCountries =
        filterCountries.length === 0 || filterCountries.includes(lead.location);
      const matchesIndustries =
        filterIndustries.length === 0 ||
        filterIndustries.includes(lead.industry);
      return matchesCountries && matchesIndustries;
    });

    if (editingFilterId) {
      // Update existing filter
      setSavedFilters((prev) =>
        prev.map((filter) =>
          filter.id === editingFilterId
            ? {
                ...filter,
                name:
                  filterNameInput ||
                  `Filter ${new Date().toLocaleDateString()}`,
                filters: {
                  countries: filterCountries,
                  industries: filterIndustries,
                  tags: filterTags,
                },
                createdAt: Date.now(),
              }
            : filter,
        ),
      );
      toast.success("Filter updated");
    } else {
      // Create new filter
      const newFilter: SavedFilter = {
        id: Date.now().toString(),
        name: filterNameInput || `Filter ${new Date().toLocaleDateString()}`,
        filters: {
          countries: filterCountries,
          industries: filterIndustries,
          tags: filterTags,
        },
        createdAt: Date.now(),
      };
      setSavedFilters((prev) => [...prev, newFilter]);
      toast.success("Filter saved");
    }

    setDisplayedLeads(filtered);
    setActiveListId(null);
    setActiveFilterId(editingFilterId || Date.now().toString());
    setCurrentPage(1);
    selection.clear();
    setFilterNameInput("");
    setFilterCountries([]);
    setFilterIndustries([]);
    setFilterTags([]);
    setEditingFilterId(null);
    setFilterModalOpen(false);
  };

  const handleClickFilter = (filterId: string) => {
    const filter = savedFilters.find((f) => f.id === filterId);
    if (filter) {
      setActiveFilterId(filterId);
      setActiveListId(null);
      setFilterCountries(filter.filters.countries);
      setFilterIndustries(filter.filters.industries);
      setFilterTags(filter.filters.tags);
      const filtered = allLeads.filter((lead) => {
        const matchesCountries =
          filter.filters.countries.length === 0 ||
          filter.filters.countries.includes(lead.location);
        const matchesIndustries =
          filter.filters.industries.length === 0 ||
          filter.filters.industries.includes(lead.industry);
        return matchesCountries && matchesIndustries;
      });
      setDisplayedLeads(filtered);
      setCurrentPage(1);
      selection.clear();
    }
  };

  const handleEditFilter = (filterId: string) => {
    const filter = savedFilters.find((f) => f.id === filterId);
    if (filter) {
      setEditingFilterId(filterId);
      setFilterNameInput(filter.name);
      setFilterCountries(filter.filters.countries);
      setFilterIndustries(filter.filters.industries);
      setFilterTags(filter.filters.tags);
      setFilterModalOpen(true);
    }
  };

  const handleDeleteFilter = (filterId: string) => {
    setSavedFilters((prev) => prev.filter((f) => f.id !== filterId));
    if (activeFilterId === filterId) {
      setActiveFilterId(null);
      setDisplayedLeads([]);
    }
    toast.success("Filter deleted");
  };

  const handleAddFilterTag = () => {
    if (filterTagInput.trim() && !filterTags.includes(filterTagInput.trim())) {
      setFilterTags((prev) => [...prev, filterTagInput.trim()]);
      setFilterTagInput("");
    }
  };

  const handleRemoveFilterTag = (tag: string) => {
    setFilterTags((prev) => prev.filter((t) => t !== tag));
  };

  // Export - ALL SELECTED LEADS
  const handleExportCSV = () => {
    if (selectedCount === 0) {
      toast.error("Please select at least one lead to export");
      return;
    }

    const selectedLeads = allLeads.filter((l) => selection.isSelected(l.id));
    const headers = [
      "Name",
      "Industry",
      "Location",
      "Email",
      "Phone",
      "Website",
    ];
    const rows = selectedLeads.map((lead) => [
      lead.name,
      lead.industry,
      lead.location,
      lead.emailUnlocked ? lead.email : "Locked",
      lead.phoneUnlocked ? lead.phone : "Locked",
      lead.website,
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leads.csv";
    a.click();
    toast.success(`Exported ${selectedLeads.length} leads`);
  };

  // Import CSV
  const handleImportCSV = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv";

    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const lines = text.trim().split("\n");

        if (lines.length < 2) {
          toast.error("CSV file must contain headers and at least one row");
          return;
        }

        const headers = lines[0]
          .split(",")
          .map((h) => h.trim().replace(/^"|"$/g, ""));
        const expectedHeaders = [
          "Name",
          "Industry",
          "Location",
          "Email",
          "Phone",
          "Website",
        ];

        const headerMatch = headers.every((h) => expectedHeaders.includes(h));
        if (!headerMatch) {
          toast.error("CSV headers don't match the expected format");
          return;
        }

        const importedLeads: Lead[] = [];
        let maxId = Math.max(...allLeads.map((l) => l.id), 0);
        const validLines = lines.slice(1).filter((line) => line.trim());
        const totalLeads = validLines.length;

        setTotalImportLeads(totalLeads);
        setImportProgress(0);
        setImportModalOpen(true);

        // Process leads with progress updates
        for (let i = 0; i < validLines.length; i++) {
          const line = validLines[i].trim();

          const values: string[] = [];
          let current = "";
          let inQuotes = false;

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
              maxId++;
              importedLeads.push({
                id: maxId,
                name,
                industry,
                location,
                email,
                phone,
                website,
                emailUnlocked: email !== "Locked",
                phoneUnlocked: phone !== "Locked",
                isImported: true,
                createdAt: Date.now(),
                source: "imported" as const,
              });
            }
          }

          // Update progress
          const progress = Math.round(((i + 1) / totalLeads) * 100);
          setImportProgress(progress);
        }

        if (importedLeads.length === 0) {
          setImportModalOpen(false);
          toast.error("No valid leads found in the CSV file");
          return;
        }

        // Simulate final processing and show completion
        setTimeout(() => {
          setAllLeads((prev) => [...prev, ...importedLeads]);
          setDisplayedLeads((prev) => [...prev, ...importedLeads]);
          setImportProgress(100);
        }, 300);

        setTimeout(() => {
          setImportModalOpen(false);
          toast.success(
            `${importedLeads.length} lead(s) imported successfully. Please save your import to lists to avoid losing this data as it's not auto saved.`,
          );
        }, 1500);
      } catch (error) {
        setImportModalOpen(false);
        toast.error("Failed to import CSV file");
        console.error("Import error:", error);
      }
    };

    input.click();
  };

  // Select all on current page
  const handleSelectAllOnPage = () => {
    if (allCurrentPageSelected) {
      selection.deselectMultiple(paginatedLeads.map((l) => l.id));
    } else {
      selection.selectMultiple(paginatedLeads.map((l) => l.id));
    }
  };

  return (
    <div className="h-screen bg-slate-50 dark:bg-slate-950 flex flex-col md:flex-row">
      {/* Sidebar */}
      <div
        className={`fixed md:relative w-64 h-screen bg-white dark:bg-slate-900 text-slate-900 dark:text-white overflow-y-auto transition-transform duration-300 z-40 border-r border-slate-200 dark:border-slate-800 ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="p-6">
          {/* Logo */}
          <div className="mb-8 mt-8 md:mt-0">
            <img
              src="https://cdn.builder.io/api/v1/image/assets%2F61e03672c0e44ebf9f94811b1213f9ac%2F96053f2a4c5048c983e108bfbfc98060?format=webp&width=200"
              alt="Automated AI Outreach"
              className="w-40 h-auto mx-auto"
            />
          </div>

          {/* Navigation */}
          <nav className="space-y-3">
            <Button
              variant="default"
              className="w-full justify-start bg-slate-700 hover:bg-slate-600 text-white"
              onClick={() => {
                setDashboardOpen(true);
                setMobileMenuOpen(false);
              }}
            >
              📊 Dashboard
            </Button>

            <Button
              className="w-full justify-start bg-purple-600 hover:bg-purple-700 text-white"
              onClick={() => {
                setAiChatOpen(true);
                setMobileMenuOpen(false);
              }}
            >
              ✨ Generate with AI
            </Button>

            {/* Lists Section */}
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="lists" className="border-none">
                <AccordionTrigger className="py-2 px-3 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-medium">
                  📋 Lists
                </AccordionTrigger>
                <AccordionContent className="mt-2 space-y-2 pb-0">
                  <div className="text-xs text-slate-600 dark:text-slate-400 mb-2">
                    {savedLists.length > 0 ? (
                      <div className="space-y-2">
                        {savedLists.map((list) => (
                          <div
                            key={list.id}
                            className="flex items-center justify-between bg-slate-200 dark:bg-slate-700 p-2 rounded cursor-pointer hover:bg-slate-300 dark:hover:bg-slate-600"
                            onClick={() => handleClickList(list.id)}
                          >
                            <span className="flex-1 truncate">{list.name}</span>
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 hover:bg-slate-300 dark:hover:bg-slate-600"
                                title="Edit list"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditList(list.id);
                                }}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 hover:bg-slate-300 dark:hover:bg-slate-600"
                                title="Delete list"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteList(list.id);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      "No lists yet"
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={() => {
                      setEditingListId(null);
                      setListNameInput("");
                      setListModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add List
                  </Button>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* Profile+ Section */}
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="filters" className="border-none">
                <AccordionTrigger className="py-2 px-3 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-medium">
                  ⚙️ Profile+
                </AccordionTrigger>
                <AccordionContent className="mt-2 space-y-2 pb-0">
                  <div className="text-xs text-slate-600 dark:text-slate-400 mb-2">
                    {savedFilters.length > 0 ? (
                      <div className="space-y-2">
                        {savedFilters.map((filter) => (
                          <div
                            key={filter.id}
                            className="flex items-center justify-between bg-slate-200 dark:bg-slate-700 p-2 rounded cursor-pointer hover:bg-slate-300 dark:hover:bg-slate-600"
                            onClick={() => handleClickFilter(filter.id)}
                          >
                            <span className="flex-1 truncate">
                              {filter.name}
                            </span>
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 hover:bg-slate-300 dark:hover:bg-slate-600"
                                title="Edit filter"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditFilter(filter.id);
                                }}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0 hover:bg-slate-300 dark:hover:bg-slate-600"
                                title="Delete filter"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteFilter(filter.id);
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      "No filters yet"
                    )}
                  </div>
                  <Button
                    size="sm"
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={() => {
                      setEditingFilterId(null);
                      setFilterNameInput("");
                      setFilterCountries([]);
                      setFilterIndustries([]);
                      setFilterTags([]);
                      setFilterModalOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-1" /> Add Filter
                  </Button>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4 flex-1">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? (
                <X className="h-6 w-6" />
              ) : (
                <Menu className="h-6 w-6" />
              )}
            </Button>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Hello, {user?.email || "User"} 👋
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setDashboardOpen(true)}
              className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 px-4 py-2 rounded-full text-sm font-medium text-white transition-all cursor-pointer"
              title="Click to view dashboard and buy credits"
            >
              Available Credits: {credits}
            </button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSettingsModalOpen(true)}
            >
              <Settings className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              title="Logout"
            >
              <LogOut className="h-5 w-5 text-red-600 dark:text-red-400" />
            </Button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-auto p-6 flex flex-col">
          {/* Action Bar */}
          <div className="mb-6 space-y-4 md:space-y-0 md:flex md:items-center md:gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search by name, location, or industry"
                className="bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              <Select
                value={sortOrder}
                onValueChange={(value: any) => setSortOrder(value)}
              >
                <SelectTrigger className="w-24">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">Name A-Z</SelectItem>
                  <SelectItem value="desc">Name Z-A</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={handleExportCSV}>
                <ArrowUp className="h-4 w-4 mr-2" /> Export
              </Button>
              <Button variant="outline" size="sm" onClick={handleImportCSV}>
                <ArrowDown className="h-4 w-4 mr-2" /> Import
              </Button>
            </div>
          </div>

          {displayedLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 text-center">
              <div className="text-slate-500 dark:text-slate-400">
                <p className="text-lg font-medium mb-2">No leads selected</p>
                <p className="text-sm">
                  Use Profile+ to create a filter or select a list to view leads
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* View Mode Toggle */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Button
                    variant={viewMode === "all" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setViewMode("all");
                      setCurrentPage(1);
                    }}
                    className="transition-colors"
                  >
                    All Leads
                  </Button>
                  <Button
                    variant={viewMode === "imported" ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setViewMode("imported");
                      setCurrentPage(1);
                    }}
                    className="transition-colors"
                  >
                    Imported Data ({displayedLeads.filter((l) => l.isImported).length})
                  </Button>
                </div>

                <Button
                  onClick={() => setWhatsappModalOpen(true)}
                  className="bg-[#25D366] hover:bg-[#128C7E] text-white transition-colors"
                  size="sm"
                >
                  <MessageSquare className="h-4 w-4 mr-2" />
                  WhatsApp Marketing
                </Button>
              </div>

              {/* Selected Count */}
              <div className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                SELECTED LEADS: {selectedCount} / TOTAL RECORDS:{" "}
                {sortedLeads.length}
              </div>

              {/* Leads Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 flex-1">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="w-12 px-4 py-3 text-left">
                        <Checkbox
                          checked={allCurrentPageSelected}
                          onCheckedChange={handleSelectAllOnPage}
                        />
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Name
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Industry
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Location
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Email
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Phone
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">
                        Website
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedLeads.map((lead) => (
                      <tr
                        key={lead.id}
                        className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50"
                      >
                        <td className="px-4 py-3">
                          <Checkbox
                            checked={selection.isSelected(lead.id)}
                            onCheckedChange={() =>
                              selection.selectLead(lead.id)
                            }
                          />
                        </td>
                        <td className="px-4 py-3 text-slate-900 dark:text-white">
                          {lead.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {lead.industry}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {lead.location}
                        </td>
                        <td className="px-4 py-3">
                          {lead.emailUnlocked ||
                          lead.source === "imported" ||
                          lead.source === "ai-generated" ? (
                            <span className="text-slate-600 dark:text-slate-400">
                              {lead.email}
                            </span>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-slate-800"
                              onClick={() => handleUnlockEmail(lead.id)}
                            >
                              Click to Unlock
                            </Button>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {lead.phoneUnlocked ||
                          lead.source === "imported" ||
                          lead.source === "ai-generated" ? (
                            <span className="text-slate-600 dark:text-slate-400">
                              {lead.phone}
                            </span>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-slate-800"
                              onClick={() => handleUnlockPhone(lead.id)}
                            >
                              Click to Unlock
                            </Button>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                          {lead.website}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-6 flex items-center justify-between">
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  Showing {start + 1} to {Math.min(end, sortedLeads.length)} of{" "}
                  {sortedLeads.length} results
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" /> Prev
                  </Button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const pageNum = i + 1;
                      return (
                        <Button
                          key={pageNum}
                          variant={
                            currentPage === pageNum ? "default" : "outline"
                          }
                          size="sm"
                          onClick={() => setCurrentPage(pageNum)}
                        >
                          {pageNum}
                        </Button>
                      );
                    })}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                    }
                  >
                    Next <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Dashboard Modal */}
      <Dialog open={dashboardOpen} onOpenChange={setDashboardOpen}>
        <DialogContent className="dark:bg-slate-900 max-w-2xl">
          <DialogHeader>
            <DialogTitle>Credits & Plans</DialogTitle>
          </DialogHeader>
          <div className="space-y-8">
            {/* Credits Display Card */}
            <div className="bg-slate-100 dark:bg-slate-800 rounded-xl p-8 border border-slate-200 dark:border-slate-700">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-3 uppercase tracking-wide">
                Current Balance
              </p>
              <div className="text-6xl font-bold text-slate-900 dark:text-white">
                {credits}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                Credits remaining
              </p>
            </div>

            {/* Credits Usage Grid */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 uppercase tracking-wide">
                How Credits Work
              </h3>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                    1
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Unlock Email
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                    2
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Unlock Phone
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mb-1">
                    5
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Generate 10 Leads
                  </p>
                </div>
              </div>
            </div>

            {/* Purchase Plans */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 uppercase tracking-wide">
                Purchase Credits
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Option 1: 12 credits for $7 */}
                <button
                  onClick={() => handleBuyCredits(12, 7)}
                  className="group relative p-5 rounded-lg border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-600 hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold text-slate-900 dark:text-white text-lg">
                    12 Credits
                  </div>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white mt-2 mb-2">
                    $7
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Quick Start
                  </div>
                </button>

                {/* Option 2: 30 credits for $17 */}
                <button
                  onClick={() => handleBuyCredits(30, 17)}
                  className="relative p-5 rounded-lg border-2 border-slate-400 dark:border-slate-500 bg-slate-900 dark:bg-slate-700 hover:border-slate-600 dark:hover:border-slate-400 hover:shadow-lg transition-all text-left ring-1 ring-slate-300 dark:ring-slate-600"
                >
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-block bg-slate-900 dark:bg-slate-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                      POPULAR
                    </span>
                  </div>
                  <div className="font-semibold text-white text-lg">
                    30 Credits
                  </div>
                  <div className="text-3xl font-bold text-white mt-2 mb-2">
                    $17
                  </div>
                  <div className="text-xs text-gray-300">
                    Best Value • Save 15%
                  </div>
                </button>

                {/* Option 3: 50 credits for $25 */}
                <button
                  onClick={() => handleBuyCredits(50, 25)}
                  className="group relative p-5 rounded-lg border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-600 hover:shadow-md transition-all text-left"
                >
                  <div className="font-semibold text-slate-900 dark:text-white text-lg">
                    50 Credits
                  </div>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white mt-2 mb-2">
                    $25
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Pro Plan • Save 20%
                  </div>
                </button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit List Modal */}
      <Dialog open={listModalOpen} onOpenChange={setListModalOpen}>
        <DialogContent className="dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle>
              {editingListId ? "Update List" : "Add List"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="Enter list name"
              className="dark:bg-slate-800 dark:border-slate-700"
              value={listNameInput}
              onChange={(e) => setListNameInput(e.target.value)}
            />
            <div className="text-sm text-slate-600 dark:text-slate-400">
              {selectedCount} leads selected
            </div>
            <div className="flex gap-2">
              <Button
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                onClick={handleAddOrUpdateList}
              >
                {editingListId ? "Update List" : "Save List"}
              </Button>
              <Button
                className="flex-1"
                variant="outline"
                onClick={() => setListModalOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Filter Modal */}
      <Dialog open={filterModalOpen} onOpenChange={setFilterModalOpen}>
        <DialogContent className="dark:bg-slate-900 max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingFilterId ? "Update Filter" : "Add Filter"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pr-2">
            <Input
              placeholder="Filter name (optional)"
              className="dark:bg-slate-800 dark:border-slate-700"
              value={filterNameInput}
              onChange={(e) => setFilterNameInput(e.target.value)}
            />

            <div>
              <label className="text-sm font-medium">Countries</label>
              <Select
                value={""}
                onValueChange={(value) => {
                  if (!filterCountries.includes(value)) {
                    setFilterCountries((prev) => [...prev, value]);
                  }
                }}
              >
                <SelectTrigger className="dark:bg-slate-800 dark:border-slate-700 mt-1">
                  <SelectValue placeholder="Add countries" />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRIES.filter((c) => !filterCountries.includes(c)).map(
                    (country) => (
                      <SelectItem key={country} value={country}>
                        {country}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
              {filterCountries.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {filterCountries.map((country) => (
                    <div
                      key={country}
                      className="bg-slate-200 dark:bg-slate-700 px-2 py-1 rounded text-sm flex items-center gap-1"
                    >
                      {country}
                      <button
                        onClick={() =>
                          setFilterCountries((prev) =>
                            prev.filter((c) => c !== country),
                          )
                        }
                        className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-sm font-medium">Industries</label>
              <Select
                value={""}
                onValueChange={(value) => {
                  if (!filterIndustries.includes(value)) {
                    setFilterIndustries((prev) => [...prev, value]);
                  }
                }}
              >
                <SelectTrigger className="dark:bg-slate-800 dark:border-slate-700 mt-1">
                  <SelectValue placeholder="Add industries" />
                </SelectTrigger>
                <SelectContent>
                  {INDUSTRIES.filter((i) => !filterIndustries.includes(i)).map(
                    (industry) => (
                      <SelectItem key={industry} value={industry}>
                        {industry}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
              {filterIndustries.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {filterIndustries.map((industry) => (
                    <div
                      key={industry}
                      className="bg-slate-200 dark:bg-slate-700 px-2 py-1 rounded text-sm flex items-center gap-1"
                    >
                      {industry}
                      <button
                        onClick={() =>
                          setFilterIndustries((prev) =>
                            prev.filter((i) => i !== industry),
                          )
                        }
                        className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-sm font-medium">Tags</label>
              <div className="flex gap-2 mt-1">
                <Input
                  placeholder="Type tag and press Enter"
                  className="dark:bg-slate-800 dark:border-slate-700"
                  value={filterTagInput}
                  onChange={(e) => setFilterTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleAddFilterTag();
                    }
                  }}
                />
                <Button onClick={handleAddFilterTag} size="sm">
                  Add
                </Button>
              </div>
              {filterTags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {filterTags.map((tag) => (
                    <div
                      key={tag}
                      className="bg-slate-200 dark:bg-slate-700 px-2 py-1 rounded text-sm flex items-center gap-1"
                    >
                      {tag}
                      <button
                        onClick={() => handleRemoveFilterTag(tag)}
                        className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button
              className="w-full bg-cyan-600 hover:bg-cyan-700 text-white"
              onClick={handleAddOrUpdateFilter}
            >
              {editingFilterId ? "Update & Search" : "Search & Save"}
            </Button>
            <Button
              className="w-full"
              variant="outline"
              onClick={() => setFilterModalOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings Modal */}
      <Dialog open={settingsModalOpen} onOpenChange={setSettingsModalOpen}>
        <DialogContent className="dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle>Account Settings</DialogTitle>
          </DialogHeader>
          <div className="py-8 text-center">
            <p className="text-slate-600 dark:text-slate-400">
              Account Settings Coming Soon
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Chat Modal */}
      <Dialog open={aiChatOpen} onOpenChange={setAiChatOpen}>
        <DialogContent className="dark:bg-slate-900 max-w-2xl h-96 flex flex-col">
          <DialogHeader>
            <DialogTitle>✨ Generate with AI Chat</DialogTitle>
          </DialogHeader>
          <div className="flex-1 flex flex-col">
            <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-800 rounded-lg p-4 mb-4 flex flex-col space-y-4">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-xs md:max-w-md px-4 py-3 rounded-lg text-sm ${
                      msg.role === "user"
                        ? "bg-cyan-500 text-white rounded-br-none shadow-md"
                        : "bg-white dark:bg-slate-700 text-slate-900 dark:text-white rounded-bl-none shadow-md"
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="Ask to generate leads..."
                className="bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white flex-1"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
              />
              <Button
                className="bg-cyan-500 hover:bg-cyan-600 text-white"
                onClick={handleSendMessage}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Progress Modal */}
      <Dialog
        open={importModalOpen}
        onOpenChange={(open) => {
          if (importProgress === 100 || !open) {
            setImportModalOpen(open);
          }
        }}
      >
        <DialogContent className="dark:bg-slate-900 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Importing Leads</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-700 dark:text-slate-300">
                  Progress
                </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {importProgress}%
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-cyan-500 to-blue-600 h-full transition-all duration-300 ease-out"
                  style={{ width: `${importProgress}%` }}
                />
              </div>
            </div>
            <div className="text-center text-sm text-slate-600 dark:text-slate-400">
              {importProgress === 100 ? (
                <span className="text-green-600 dark:text-green-400 font-medium">
                  ✓ Import completed successfully!
                </span>
              ) : (
                <span>
                  Processing{" "}
                  {Math.round((importProgress / 100) * totalImportLeads)} of{" "}
                  {totalImportLeads} leads...
                </span>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 md:hidden z-30"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <WhatsAppModal
        open={whatsappModalOpen}
        onOpenChange={setWhatsappModalOpen}
        selectedLeads={allLeads.filter((l) => selection.isSelected(l.id))}
      />
    </div>
  );
}
