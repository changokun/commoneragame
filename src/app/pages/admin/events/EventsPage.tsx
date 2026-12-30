import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import { AdminNav } from "../../../components/AdminNav";
import { Button } from "../../../components/ui/button";
import { Loader2, Heart, Flag, MessageSquare, ChevronUp, ChevronDown, Download, Upload } from "lucide-react";
import { Event, Feedback } from "../../../types";
import { formatEventDateForDisplay } from "../../../utils";
import { chronologicalSortKey } from "../../../game/placement";
import { adminFetch, setEventsStatus } from "../../../services/adminAuth";
import { DIFFICULTY_LABELS, STATUS_LABELS } from "../../../constants";
import { listTags, type AdminTag } from "../../../services/adminTags";
import { buildTagRows, tagMatcher } from "../tags/tagTree";
import { TagFilter } from "./TagFilter";
import { readEventsView, saveEventsView } from "./eventsView";
import { rollingEditPath, startRollingEdit } from "./rollingEdit";

// Import Table components for structured data display
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "../../../components/ui/table";

// Import Pagination components for navigation
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
  PaginationLink,
} from "../../../components/ui/pagination";

// Import Select components for items per page dropdown
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../../components/ui/select";

// Import Input component for search
import { Input } from "../../../components/ui/input";

// Import Checkbox and Label components for difficulty filter
import { Checkbox } from "../../../components/ui/checkbox";
import { Label } from "../../../components/ui/label";


/**
 * The Download button is off until someone needs it. Flip to true to turn it
 * back on; handleDownload is unchanged.
 */
const DOWNLOAD_ENABLED = false;

export function EventsPage() {
  // ==========================================================================
  // STATE MANAGEMENT
  // ==========================================================================
  
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const navigate = useNavigate();

  // What a rolling edit did, passed along by the edit page when it ends.
  // Copied into state, then wiped from the history entry by the effect, so
  // reloading the page doesn't show it again.
  const location = useLocation();
  const [rollingMessage] = useState<string | undefined>(location.state?.message);
  useEffect(() => {
    if (location.state?.message) navigate('.', { replace: true, state: null });
  }, [location.state, navigate]);

  // The filters, sorting and page as they were last left (eventsView.ts).
  // useState with a function: storage is read once, on the first render. The
  // states below start from it, and an effect further down saves changes.
  const [savedView] = useState(readEventsView);

  // Pagination state
  // currentPage: which page the user is currently viewing (1-indexed)
  // itemsPerPage: how many events to show per page, with options for user selection
  const [currentPage, setCurrentPage] = useState(savedView.currentPage);
  const [itemsPerPage, setItemsPerPage] = useState(savedView.itemsPerPage);

  // Sorting state
  // sortBy: which column to sort by (date, difficulty, favorites, unresolved)
  // sortDirection: ascending or descending order
  const [sortBy, setSortBy] = useState<string | null>(savedView.sortBy);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(savedView.sortDirection);

  // Search state - regex pattern for filtering events
  const [searchQuery, setSearchQuery] = useState(savedView.searchQuery);

  // Difficulty filter state - array of selected difficulty numbers (1-5)
  // Empty array means all difficulties (no filtering)
  const [selectedDifficulties, setSelectedDifficulties] = useState<number[]>(savedView.difficulties);

  // Status filter state - array of selected status strings
  // Empty array means all statuses (no filtering)
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(savedView.statuses);

  // Tag filter: every tag there is, and the ids of the chosen ones.
  const [tags, setTags] = useState<AdminTag[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>(savedView.tags);

  // Only events players submitted (through /contribute or "My events").
  const [onlyContributed, setOnlyContributed] = useState(savedView.onlyContributed);

  // Bulk status change: the ticked events' ids (a Set, for quick lookups),
  // whether a change is being saved, and the result to announce.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // Difficulty levels configuration for rendering checkboxes
  // Maps numeric difficulty values to display labels
  const DIFFICULTY_LEVELS = [
    { value: 1, label: 'Easy' },
    { value: 2, label: 'Elementary' },
    { value: 3, label: 'Secondary' },
    { value: 4, label: 'University' },
    { value: 5, label: 'PhD' },
  ];

  // Status levels configuration for rendering checkboxes
  // Maps status enum values to display labels
  const STATUS_LEVELS = [
    { value: 'pending', label: 'Pending' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'published', label: 'Published' },
  ];

  // ==========================================================================
  // FEEDBACK PILLS - Display unresolved feedback counts by type
  // ==========================================================================

  /**
   * Color mapping for feedback types
   * Matches the color scheme used in feedback action buttons
   */
  const feedbackColors: Record<string, { text: string; bg: string; fill: string }> = {
    favorite: { text: 'text-red-500', bg: 'bg-red-500/10', fill: 'fill-red-500' },
    flag: { text: 'text-amber-500', bg: 'bg-amber-500/10', fill: 'fill-amber-500' },
    comment: { text: 'text-blue-500', bg: 'bg-blue-500/10', fill: 'fill-blue-500' },
  };

  /**
   * Get the appropriate icon component for a feedback type
   */
  const getFeedbackIcon = (type: string) => {
    switch (type) {
      case 'favorite': return Heart;
      case 'flag': return Flag;
      case 'comment': return MessageSquare;
      default: return MessageSquare;
    }
  };

  /**
   * Get counts of unresolved feedbacks grouped by type for a single event
   * Filters feedbacks where isResolved is false, then groups by type
   * Returns an object with type as key and count as value
   */
  const getUnresolvedFeedbackCounts = useCallback((event: Event) => {
    const counts: Record<string, number> = {};
    
    if (!event.feedbacks) return counts;
    
    // Filter unresolved feedbacks and count by type
    event.feedbacks
      .filter((f: Feedback) => !f.isResolved)
      .forEach((f: Feedback) => {
        counts[f.type] = (counts[f.type] || 0) + 1;
      });
    
    return counts;
  }, []);

  /**
   * Get the count of favorite feedbacks for an event
   * Counts all favorite type feedbacks regardless of resolved status
   */
  const getFavoriteCount = useCallback((event: Event) => {
    if (!event.feedbacks) return 0;
    return event.feedbacks.filter((f: Feedback) => f.type === 'favorite').length;
  }, []);

  /**
   * Get the count of unresolved flag feedbacks for an event
   * Counts only flag type feedbacks that are not yet resolved
   */
  const getUnresolvedFlagCount = useCallback((event: Event) => {
    if (!event.feedbacks) return 0;
    return event.feedbacks.filter((f: Feedback) => f.type === 'flag' && !f.isResolved).length;
  }, []);

  /**
   * Render feedback pills for unresolved feedbacks for a single event
   * Shows icon + count for each feedback type with unresolved items
   */
  const renderFeedbackPills = (event: Event) => {
    const counts = getUnresolvedFeedbackCounts(event);
    const types = Object.keys(counts);
    
    if (types.length === 0) return null;
    
    return (
      <div className="flex flex-wrap gap-1">
        {types.map(type => {
          const Icon = getFeedbackIcon(type);
          const colors = feedbackColors[type] || feedbackColors.comment;
          return (
            <span 
              key={type}
              className={`flex items-center gap-1 text-xs ${colors.bg} ${colors.text} px-2 py-0.5 rounded-full whitespace-nowrap`}
            >
              <Icon className={`w-3 h-3 ${colors.fill}`} />
              <span>{counts[type]}</span>
            </span>
          );
        })}
      </div>
    );
  };

  // ==========================================================================
  // PAGINATION LOGIC
  // ==========================================================================

  // useEffect: fetch all events on component mount
  // No dependencies array means this runs once when component mounts
  useEffect(() => {
    const fetchAllEvents = async () => {
      try {
        // Fetch all events with feedbacks included
        // Currently client-side pagination; could be changed to server-side
        // by adding &page=${currentPage}&limit=${itemsPerPage} if backend supports it
        // The tags load alongside, before anything shows: without them a
        // remembered tag filter would first hide too many events. If only they
        // fail, the list still works, so that isn't an error for the page.
        const [response, allTags] = await Promise.all([
          adminFetch('/admin/events/?includeFeedbacks=true'),
          listTags().catch((err) => {
            console.error('Failed to fetch tags:', err);
            return [];
          }),
        ]);
        setTags(allTags);
        if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
        const data = await response.json();
        setEvents(data.events);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        console.error('Failed to fetch events:', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchAllEvents();
  }, []);

  // ==========================================================================
  // SEARCH & FILTERING LOGIC
  // ==========================================================================

  /**
   * Filter events based on search query, difficulty, and status selection
   * Uses regex for search if valid, falls back to simple string includes
   * Filters by selected difficulty levels and status values if any are selected
   */
  // useMemo: the tag tree is worked out again only when the tags or the choice change
  const matchesTags = useMemo(() => tagMatcher(buildTagRows(tags), selectedTags), [tags, selectedTags]);

  const filteredEvents = useMemo(() => {
    return events.filter(event => {
      // Search filter - if searchQuery is empty, always passes
      let matchesSearch = true;
      if (searchQuery) {
        try {
          const regex = new RegExp(searchQuery, 'i');
          const title = event.title || event.name || '';
          const description = event.description || '';
          matchesSearch = regex.test(title) || regex.test(description);
        } catch (e) {
          const query = searchQuery.toLowerCase();
          const title = (event.title || event.name || '').toLowerCase();
          const description = (event.description || '').toLowerCase();
          matchesSearch = title.includes(query) || description.includes(query);
        }
      }
      
      // Difficulty filter - if no difficulties selected, always passes
      const matchesDifficulty = selectedDifficulties.length === 0 ||
        selectedDifficulties.includes(event.difficulty || 0);
      
      // Status filter - if no statuses selected, always passes
      const matchesStatus = selectedStatuses.length === 0 ||
        selectedStatuses.includes(event.status || '');
      
      // Source filter - only events with a submitting player
      const matchesSource = !onlyContributed || Boolean(event.submitter);

      return matchesSearch && matchesDifficulty && matchesStatus && matchesSource && matchesTags((event.tags ?? []).map(String));
    });
  }, [events, searchQuery, selectedDifficulties, selectedStatuses, onlyContributed, matchesTags]);

  // Calculate pagination derived values using useMemo for performance
  // Only recalculates when filteredEvents, currentPage, or itemsPerPage change
  const totalCount = filteredEvents.length;
  const totalPages = useMemo(() => Math.ceil(totalCount / itemsPerPage), [totalCount, itemsPerPage]);

  // useEffect: remember the view whenever any part of it changes, so it's the
  // same on the next visit, and in the tab an event was opened in.
  useEffect(() => {
    saveEventsView({
      searchQuery,
      difficulties: selectedDifficulties,
      statuses: selectedStatuses,
      tags: selectedTags,
      onlyContributed,
      sortBy,
      sortDirection,
      itemsPerPage,
      currentPage,
    });
  }, [searchQuery, selectedDifficulties, selectedStatuses, selectedTags, onlyContributed, sortBy, sortDirection, itemsPerPage, currentPage]);

  // useEffect: step back to the last page if the current one no longer exists,
  // e.g. after publishing the last events on a page of pending ones. Only once
  // the events have loaded: before that, or if loading failed, there are no
  // pages at all, and the remembered one would be lost.
  useEffect(() => {
    if (!isLoading && !error && currentPage > Math.max(1, totalPages)) setCurrentPage(Math.max(1, totalPages));
  }, [isLoading, error, currentPage, totalPages]);

  // ==========================================================================
  // SORTING LOGIC
  // ==========================================================================

  /**
   * Handler for changing the sort column
   * If clicking the same column, toggles direction
   * If clicking a different column, sorts ascending by default
   */
  const handleSort = useCallback((column: string) => {
    if (sortBy === column) {
      // Toggle direction if clicking the same column
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      // Sort ascending by default when clicking a new column
      setSortBy(column);
      setSortDirection('asc');
    }
    // Reset to first page when sorting changes
    setCurrentPage(1);
  }, [sortBy]);

  /**
   * Get the sort value for an event based on the current sort column
   * Returns a comparable value for sorting
   * For status: maps to numeric priority (published=0, pending=1, rejected=2) for sorting
   */
  const getSortValue = useCallback((event: Event): number | Date | null => {
    switch (sortBy) {
      case 'date':
				// Cache the key on the event so sorting large lists stays fast.
				// chronologicalSortKey keeps every BCE event before year 1 CE.
				// (The old key, dateBCE * 10^13 ms, put 1-6 BCE among CE events:
				// 5 BCE sorted like 385 CE.)
				if (event.dateSortIndex === undefined) {
					event.dateSortIndex = chronologicalSortKey(event);
				}

				return event.dateSortIndex;
      case 'difficulty':
        return event.difficulty || 0;
      case 'favorites':
        return getFavoriteCount(event);
      case 'unresolved':
        return getUnresolvedFlagCount(event);
      case 'status':
        // Map status to numeric priority for consistent sorting
        // published first (0), then pending (1), then rejected (2)
        switch (event.status) {
          case 'published': return 0;
          case 'pending': return 1;
          case 'rejected': return 2;
          default: return 3; // unknown status - sort last
        }
      default:
        return null;
    }
  }, [sortBy, getFavoriteCount, getUnresolvedFlagCount]);

  // Every matching event, in the order shown (all pages)
  const orderedEvents = useMemo(() => {
    // Create a copy of filteredEvents to sort
    let sortedEvents = [...filteredEvents];
    
    // Sort if a sort column is selected
    if (sortBy) {
      sortedEvents.sort((a, b) => {
        const aVal = getSortValue(a);
        const bVal = getSortValue(b);
        
        // Handle null values (events without the field)
        if (aVal === null && bVal === null) return 0;
        if (aVal === null) return 1; // nulls last
        if (bVal === null) return -1; // nulls last
        
        // Compare values
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        }
        
        // For Date objects, convert to timestamp for comparison
        if (aVal instanceof Date && bVal instanceof Date) {
          const aTime = aVal.getTime();
          const bTime = bVal.getTime();
          return sortDirection === 'asc' ? aTime - bTime : bTime - aTime;
        }
        
        return 0;
      });
    }
    
    return sortedEvents;
  }, [filteredEvents, sortBy, sortDirection, getSortValue]);

  // The part of them on the current page
  const paginatedEvents = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return orderedEvents.slice(startIndex, startIndex + itemsPerPage);
  }, [orderedEvents, currentPage, itemsPerPage]);

  /** Go through every matching event on the edit page, one after another. */
  const beginRollingEdit = () => {
    startRollingEdit(orderedEvents.map((event) => event._id));
    navigate(rollingEditPath(orderedEvents[0]._id));
  };

  // ==========================================================================
  // BULK STATUS CHANGE
  // ==========================================================================

  /** Tick or untick one event. */
  const toggleSelected = (id: string, on: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
    setBulkMessage(null);
  };

  // The header checkbox ticks or unticks every event on this page.
  const pageIds = paginatedEvents.map(e => e._id);
  const pageSelectedCount = pageIds.filter(id => selectedIds.has(id)).length;
  const headerChecked: boolean | 'indeterminate' =
    pageIds.length > 0 && pageSelectedCount === pageIds.length ? true : pageSelectedCount > 0 ? 'indeterminate' : false;
  const togglePage = (on: boolean) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      pageIds.forEach(id => (on ? next.add(id) : next.delete(id)));
      return next;
    });
    setBulkMessage(null);
  };

  /** Tick every event matching the filters, on all pages. */
  const selectAllMatching = () => setSelectedIds(new Set(filteredEvents.map(e => e._id)));

  /**
   * Set the ticked events' status in one request, then update the list
   * here rather than reloading it all.
   */
  const applyBulkStatus = async (status: 'pending' | 'published' | 'rejected') => {
    const ids = [...selectedIds];
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const updated = await setEventsStatus(ids, status);
      setEvents(prev => prev.map(e => (selectedIds.has(e._id) ? { ...e, status } : e)));
      setSelectedIds(new Set());
      const label = STATUS_LABELS[status].toLowerCase();
      const unchanged = ids.length - updated;
      setBulkMessage({
        text: `${updated} ${updated === 1 ? 'event' : 'events'} set to ${label}.` +
          (unchanged > 0 ? ` ${unchanged} already ${unchanged === 1 ? 'was' : 'were'}.` : ''),
        isError: false,
      });
    } catch (err) {
      setBulkMessage({ text: err instanceof Error ? err.message : 'The change failed.', isError: true });
    } finally {
      setBulkBusy(false);
    }
  };

  // Handler for changing the current page
  // Ensures page stays within valid range (1 to totalPages)
  const goToPage = useCallback((page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  }, [totalPages]);

  // Handler for going to next page
  const goToNextPage = useCallback(() => {
    if (currentPage < totalPages) {
      setCurrentPage(p => p + 1);
    }
  }, [currentPage, totalPages]);

  // Handler for going to previous page
  const goToPreviousPage = useCallback(() => {
    if (currentPage > 1) {
      setCurrentPage(p => p - 1);
    }
  }, [currentPage]);

  // Handler for changing items per page
  // Resets to first page to avoid showing empty results
  const handleItemsPerPageChange = useCallback((value: string) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
  }, []);

  // Handler for search input change
  // Resets to first page when search changes
  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  }, []);

  // ==========================================================================
  // DOWNLOAD & UPLOAD LOGIC
  // ==========================================================================

  // State for upload functionality
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{ message: string; isError: boolean } | null>(null);

  /**
   * Handler for downloading filtered events as JSON file
   * Uses browser-native Blob URL approach for client-side download
   * Downloads ALL filtered events (not just current page) to match visible data
   */
  const handleDownload = useCallback(() => {
    // Create JSON string from filtered events (all visible events, not just paginated)
    const jsonString = JSON.stringify(filteredEvents, null, 2);
    
    // Create Blob with JSON data
    const blob = new Blob([jsonString], { type: 'application/json' });
    
    // Create object URL for the blob
    const url = URL.createObjectURL(blob);
    
    // Create temporary anchor element to trigger download
    const link = document.createElement('a');
    link.href = url;
    link.download = `events-${new Date().toISOString().split('T')[0]}.json`;
    
    // Append to body, click, and remove
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    // Clean up object URL to free memory
    setTimeout(() => URL.revokeObjectURL(url), 100);
  }, [filteredEvents]);

  /**
   * Handler for file selection - stores the selected file in state
   * Resets upload status when a new file is selected
   */
  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setUploadFile(e.target.files[0]);
      setUploadStatus(null);
    }
  }, []);

  /**
   * Handler for uploading JSON file to the API
   * Sends file as multipart/form-data to /admin/events/upload endpoint
   * Validates JSON before sending, but sends the file itself via FormData
   * Expects 204 on success or error messages on failure
   */
  const handleUpload = useCallback(async () => {
    if (!uploadFile) {
      setUploadStatus({ message: 'No file selected', isError: true });
      return;
    }

    try {
      // Validate JSON before sending
      // Read file content and parse to ensure it's valid JSON array
      const fileContent = await uploadFile.text();
      let eventsData;
      try {
        eventsData = JSON.parse(fileContent);
        if (!Array.isArray(eventsData)) {
          throw new Error('JSON root should be an array of events');
        }
      } catch (parseError) {
        setUploadStatus({ 
          message: `Invalid JSON: ${parseError instanceof Error ? parseError.message : 'Unknown error'}`,
          isError: true 
        });
        return;
      }

      // Create FormData and append the file
      // Browser will automatically set Content-Type with boundary for multipart/form-data
      const formData = new FormData();
      formData.append('file', uploadFile);

      // Send to API endpoint using multipart/form-data
      const response = await adminFetch('/admin/events/upload', {
        method: 'POST',
        // Do NOT set Content-Type header - browser will set it automatically
        // with the correct boundary parameter for multipart/form-data
        body: formData,
      });

      if (!response.ok) {
        // Try to get error message from response
        let errorMessage = `Upload failed: ${response.status}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch (e) {
          // If can't parse error response, use status text
          errorMessage = response.statusText || errorMessage;
        }
        setUploadStatus({ message: errorMessage, isError: true });
        return;
      }

      // Success - 204 No Content expected
      setUploadStatus({ message: 'Added as pending events. Reload the page to see them.', isError: false });
      setUploadFile(null);
      
      // Clear the file input
      const fileInput = document.getElementById('file-upload') as HTMLInputElement;
      if (fileInput) {
        fileInput.value = '';
      }

    } catch (err) {
      setUploadStatus({ 
        message: `Upload error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        isError: true 
      });
    }
  }, [uploadFile]);

  // ==========================================================================
  // SORTABLE TABLE HEADER COMPONENT
  // ==========================================================================

  /**
   * SortableTableHead component - a table header that can be clicked to sort
   * Shows sort direction indicator when active
   */
  const SortableTableHead = ({ 
    column, 
    children, 
    className = ""
  }: { 
    column: string;
    children: React.ReactNode;
    className?: string;
  }) => {
    const isSorted = sortBy === column;
    return (
      <TableHead 
        className={`cursor-pointer select-none ${className}`}
        onClick={() => handleSort(column)}
      >
        <div className="flex items-center justify-center gap-1">
          {children}
          {isSorted && (
            sortDirection === 'asc' ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )
          )}
        </div>
      </TableHead>
    );
  };

  // ==========================================================================
  // PAGINATION CONTROLS COMPONENT
  // Reusable component for top and bottom of the table
  // ==========================================================================

  /**
   * PaginationControls component - displays pagination info and navigation
   * Shows: items per page selector, showing X-Y of Z, and page navigation buttons
   */
  const PaginationControls = () => (
    <div className="flex items-center justify-between py-2">
      {/* Left side: Items per page selector and showing info */}
      <div className="flex items-center gap-4 grow-0 whitespace-nowrap">
        <span className="text-sm text-muted-foreground">
          Showing {totalCount === 0 ? 0 : ((currentPage - 1) * itemsPerPage) + 1}-{Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-sm">Per page:</span>
          <Select
            value={itemsPerPage.toString()}
            onValueChange={handleItemsPerPageChange}
          >
            <SelectTrigger className="w-[80px] h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
              <SelectItem value="500">500</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Right side: Page navigation buttons */}
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              onClick={goToPreviousPage}
              className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
            />
          </PaginationItem>
          <PaginationItem>
            <span className="text-sm px-2">
              Page {currentPage} of {totalPages}
            </span>
          </PaginationItem>
          <PaginationItem>
            <PaginationNext
              onClick={goToNextPage}
              className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );

  // ==========================================================================
  // LOADING AND ERROR STATES
  // ==========================================================================

  // Show loading spinner while events are being fetched
  // The navigation is in all three returns, so it's there while loading and
  // after an error too.
  if (isLoading) return (
    <div className="p-8">
      <AdminNav />
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <span className="ml-3">Loading events...</span>
      </div>
    </div>
  );

  // Show error message if fetching failed
  if (error) return (
    <div className="p-8">
      <AdminNav />
      <div className="text-center p-8">
        <h2 className="text-2xl font-bold text-destructive mb-4">Error Loading Events</h2>
        <p className="text-muted-foreground mb-4">{error}</p>
        <Button onClick={() => window.location.reload()}>Retry</Button>
      </div>
    </div>
  );

  // ==========================================================================
  // MAIN RENDER
  // ==========================================================================

  return (
    <div className="p-8">
      <AdminNav />
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Events</h1>
        {/* The filters are remembered, so say when some events are hidden */}
        <span className="text-muted-foreground">
          {totalCount === events.length ? `${totalCount} total` : `${totalCount} of ${events.length} match the filters`}
        </span>
      </div>
			{rollingMessage && <p role="status" className="mb-4 rounded-md border bg-muted px-4 py-3 text-sm font-medium">{rollingMessage}</p>}
			{/* SEARCH INPUT - Filter by title or description */}
			<div className="mb-4">
				<div className="flex items-center gap-2">
					<label htmlFor="search" className="text-sm font-medium whitespace-nowrap">
						Search:
					</label>
					<Input
						id="search"
						type="text"
						placeholder="Title or description (regex supported)"
						value={searchQuery}
						onChange={handleSearchChange}
						className="w-[300px]"
					/>
					{searchQuery && (
						<Button
							variant="ghost"
							size="sm"
							onClick={() => {
								setSearchQuery('');
								setCurrentPage(1);
							}}
						>
							Clear
						</Button>
					)}
				</div>
			</div>

			{/* DIFFICULTY FILTER - Checkboxes for each difficulty level */}
			<div className="mb-4">
				<div className="flex items-center gap-2 flex-wrap">
					<span className="text-sm font-medium whitespace-nowrap">Difficulty:</span>
					{DIFFICULTY_LEVELS.map(level => (
						<div key={level.value} className="flex items-center gap-1">
							<Checkbox
								id={`difficulty-${level.value}`}
								checked={selectedDifficulties.includes(level.value)}
								onCheckedChange={(checked) => {
									if (checked) {
										setSelectedDifficulties(prev => [...prev, level.value]);
									} else {
										setSelectedDifficulties(prev => prev.filter(d => d !== level.value));
									}
									setCurrentPage(1);
								}}
							/>
							<Label htmlFor={`difficulty-${level.value}`} className="text-sm">
								{level.label}
							</Label>
						</div>
					))}
					{selectedDifficulties.length > 0 && (
						<Button
							variant="ghost"
							size="sm"
							onClick={() => {
								setSelectedDifficulties([]);
								setCurrentPage(1);
							}}
						>
							Clear
						</Button>
					)}
				</div>
			</div>

			{/* STATUS FILTER - Checkboxes for each status */}
			<div className="mb-4">
				<div className="flex items-center gap-2 flex-wrap">
					<span className="text-sm font-medium whitespace-nowrap">Status:</span>
					{STATUS_LEVELS.map(status => (
						<div key={status.value} className="flex items-center gap-1">
							<Checkbox
								id={`status-${status.value}`}
								checked={selectedStatuses.includes(status.value)}
								onCheckedChange={(checked) => {
									if (checked) {
										setSelectedStatuses(prev => [...prev, status.value]);
									} else {
										setSelectedStatuses(prev => prev.filter(s => s !== status.value));
									}
									setCurrentPage(1);
								}}
							/>
							<Label htmlFor={`status-${status.value}`} className="text-sm">
								{status.label}
							</Label>
						</div>
					))}
					{selectedStatuses.length > 0 && (
						<Button
							variant="ghost"
							size="sm"
							onClick={() => {
								setSelectedStatuses([]);
								setCurrentPage(1);
							}}
						>
							Clear
						</Button>
					)}
				</div>
			</div>

			{/* TAG FILTER */}
			<TagFilter
				tags={tags}
				selected={selectedTags}
				onChange={(next) => {
					setSelectedTags(next);
					setCurrentPage(1);
				}}
			/>

			{/* SOURCE FILTER - only events players submitted */}
			<div className="mb-4 flex items-center gap-2">
				<Checkbox
					id="only-contributed"
					checked={onlyContributed}
					onCheckedChange={(checked) => {
						setOnlyContributed(checked === true);
						setCurrentPage(1);
					}}
				/>
				<Label htmlFor="only-contributed" className="text-sm">Only events submitted by players</Label>
			</div>

			{/* EXPORT / IMPORT: the two file actions side by side, each with a hint */}
			<div className="flex flex-wrap items-start gap-x-8 gap-y-3">
			{/* DOWNLOAD BUTTON - Download all filtered events as JSON.
			    Turned off for now (DOWNLOAD_ENABLED): nobody needs it yet, and a
			    downloaded file can't be uploaded back (the API would try to create
			    events with ids that already exist). Set it to true to turn it back on.
			    The hint under it (aria-describedby) says why it's off, or, when on,
			    what's in the file. */}
			<div className="flex flex-col gap-1">
				<Button
					variant="outline"
					size="sm"
					onClick={handleDownload}
					disabled={!DOWNLOAD_ENABLED || totalCount === 0}
					aria-describedby="download-hint"
					className="self-start"
				>
					<Download className="w-4 h-4 mr-1" />
					Download {totalCount} matching {totalCount === 1 ? "event" : "events"} (.json)
				</Button>
				<p id="download-hint" className="text-xs text-muted-foreground max-w-xs">
					{DOWNLOAD_ENABLED
						? "Every event that matches the filters (all pages), with its feedback. A copy for reading or editing, not a backup to upload again."
						: "Turned off until it's needed. It would save every event that matches the filters (all pages), with its feedback."}
				</p>
			</div>
			
			{/* UPLOAD BUTTON & FILE INPUT - Upload JSON file to create events for review */}
			<div className="flex items-center gap-2">
				<input
					type="file"
					id="file-upload"
					accept=".json,application/json"
					onChange={handleFileChange}
					className="hidden"
				/>
				<div className="flex flex-col gap-1">
					<Button
						variant="outline"
						size="sm"
						onClick={() => document.getElementById('file-upload')?.click()}
						aria-describedby="upload-hint"
						className="self-start"
					>
						<Upload className="w-4 h-4 mr-1" />
						Add new events from .json…
					</Button>
					<p id="upload-hint" className="text-xs text-muted-foreground max-w-sm">
						Each item in the file (a JSON array) becomes a new event, set to Pending for review. Existing events are never changed. Tags can be names.
					</p>
				</div>
				{uploadFile && (
					<>
						<span className="text-sm text-muted-foreground">
							{uploadFile.name}
						</span>
						<Button
							variant="outline"
							size="sm"
							onClick={handleUpload}
						>
							Add as pending events
						</Button>
					</>
				)}
				{uploadStatus && (
					<span className={`text-sm ${uploadStatus.isError ? 'text-destructive' : 'text-green-500'}`}>
						{uploadStatus.message}
					</span>
				)}
			</div>
			</div>

			{/* PAGINATION CONTROLS - TOP */}
			<PaginationControls />

			{/* BULK ACTIONS - change the ticked events' status at once.
			    role="status" announces the result without moving focus. */}
			<div className="my-3 flex flex-wrap items-center gap-2 min-h-9">
				{selectedIds.size > 0 ? (
					<>
						<span className="text-sm font-medium">{selectedIds.size} selected</span>
						<Button size="sm" disabled={bulkBusy} onClick={() => applyBulkStatus('published')}>Publish</Button>
						<Button size="sm" variant="outline" disabled={bulkBusy} onClick={() => applyBulkStatus('pending')}>Set to pending</Button>
						<Button size="sm" variant="outline" disabled={bulkBusy} onClick={() => applyBulkStatus('rejected')}>Reject</Button>
						{bulkBusy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Saving" />}
						{selectedIds.size < totalCount && (
							<Button size="sm" variant="ghost" disabled={bulkBusy} onClick={selectAllMatching}>
								Select all {totalCount} matching
							</Button>
						)}
						<Button size="sm" variant="ghost" disabled={bulkBusy} onClick={() => setSelectedIds(new Set())}>Clear selection</Button>
					</>
				) : (
					<span className="text-sm text-muted-foreground">Tick events to publish, reject or return them to pending together.</span>
				)}
				<span role="status" className={`text-sm ${bulkMessage?.isError ? 'text-destructive' : ''}`}>
					{bulkMessage?.text}
				</span>
				{/* Goes through the whole filtered list, whatever is ticked */}
				<Button size="sm" variant="outline" className="ml-auto" disabled={totalCount === 0} onClick={beginRollingEdit}>
					Rolling edit ({totalCount} {totalCount === 1 ? "event" : "events"})
				</Button>
			</div>

			{/* TABLE - Displays paginated events */}
			<Table>
				<TableHeader>
					<TableRow>
						{/* Selection column: the header box ticks the whole page */}
						<TableHead className="w-[40px]">
							<Checkbox
								aria-label="Select all events on this page"
								checked={headerChecked}
								onCheckedChange={(checked) => togglePage(checked === true)}
							/>
						</TableHead>
						{/* Date column - sortable by date */}
						<SortableTableHead column="date" className="w-[120px]">
							Date
						</SortableTableHead>
						{/* Title column - NOT sortable per user request */}
						<TableHead>Title</TableHead>
						{/* Description column - NOT sortable per user request */}
						<TableHead>Description</TableHead>
						{/* Favorites column - sortable by favorite count */}
						<SortableTableHead column="favorites" className="w-[80px] text-center">
							Favorites
						</SortableTableHead>
						{/* Unresolved column - sortable by unresolved flag count */}
						<SortableTableHead column="unresolved" className="w-[80px] text-center">
							Unresolved
						</SortableTableHead>
						{/* Difficulty column - sortable by difficulty rating */}
						<SortableTableHead column="difficulty" className="w-[80px] text-center">
							Difficulty
						</SortableTableHead>
						{/* Status column - sortable by status */}
						<SortableTableHead column="status" className="w-[100px] text-center">
							Status
						</SortableTableHead>
						{/* Who submitted it (blank for events admins added) */}
						<TableHead className="w-[140px]">Submitted by</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{paginatedEvents.map((event) => (
						// Make entire row clickable to open edit page in new tab
						<TableRow 
							key={event._id}
							onClick={() => window.open(`/admin/events/edit/${event._id}`, '_blank')}
							className="cursor-pointer hover:bg-muted/50"
						>
							{/* Selection: stopPropagation so ticking doesn't open the event */}
							<TableCell onClick={(e) => e.stopPropagation()}>
								<Checkbox
									aria-label={`Select ${event.title || event._id}`}
									checked={selectedIds.has(event._id)}
									onCheckedChange={(checked) => toggleSelected(event._id, checked === true)}
								/>
							</TableCell>
							{/* Date column */}
							<TableCell>
								{event.date || event.dateBCE ? (
									<span className="text-sm text-muted-foreground">
										{/* {event.dateSortIndex} | 
										{event.dateBCE} | 
										{event.date} |  */}
										{formatEventDateForDisplay(event)}
									</span>
								) : (
									<span className="text-destructive">NO DATE</span>
								)}
							</TableCell>
							
							{/* Title column */}
							<TableCell className="font-medium">
								{event.title || event.name || event._id}
							</TableCell>
							
							{/* Description column - truncated to prevent overflow */}
							<TableCell className="max-w-[300px] truncate">
								{event.description || "-"}
							</TableCell>
							
							{/* Favorites column - shows count of favorite feedbacks */}
							<TableCell className="text-center">
								{getFavoriteCount(event) > 0 ? (
									<div className="flex items-center justify-center gap-1">
										<Heart className="w-4 h-4 fill-red-500 text-red-500" />
										<span>{getFavoriteCount(event)}</span>
									</div>
								) : "-"}
							</TableCell>
							
							{/* Unresolved column - shows count of unresolved flag feedbacks */}
							<TableCell className="text-center">
								{getUnresolvedFlagCount(event) > 0 ? (
									<div className="flex items-center justify-center gap-1">
										<Flag className="w-4 h-4 fill-amber-500 text-amber-500" />
										<span>{getUnresolvedFlagCount(event)}</span>
									</div>
								) : "-"}
							</TableCell>
							
							{/* Difficulty column */}
							<TableCell className="text-center">
								{event.difficulty ? DIFFICULTY_LABELS[event.difficulty as keyof typeof DIFFICULTY_LABELS] : "-"}
							</TableCell>
							{/* Status column */}
							<TableCell className="text-center">
								{event.status ? STATUS_LABELS[event.status as keyof typeof STATUS_LABELS] : "-"}
							</TableCell>
							{/* Submitted by */}
							<TableCell className="text-sm">
								{event.submitter ? (
									<>
										{event.submitter.username}
										{event.submitter.contributorBlocked && <span className="text-muted-foreground"> (blocked)</span>}
									</>
								) : (
									<span className="text-muted-foreground">-</span>
								)}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>

			{/* PAGINATION CONTROLS - BOTTOM */}
			<PaginationControls />
    </div>
  );
}
