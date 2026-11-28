import { useSearch, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { getFilterOptions, searchLaptops } from "@/server/laptops";

type FilterCategory =
  | "brand"
  | "gpuModel"
  | "processorModel"
  | "ramType"
  | "ram"
  | "storageType"
  | "storageCapacity"
  | "stockStatus"
  | "screenSize"
  | "screenResolution"
  | "processorBrand"
  | "gpuBrand"
  | "graphicsType"
  | "backlightType"
  | "refreshRate"
  | "vram"
  | "year"
  | "model"
  | "shortDesc"
  | "tags"
  | "minPrice"
  | "maxPrice";

export function useNewSearch() {
  const search = useSearch({ from: "/search" }) as {
    term?: string;
  } & Record<string, any>;
  const navigate = useNavigate({ from: "/search" });

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(9); // Set limit to 9

  // Extract term directly - much simpler
  const term = search.term || "";

  // Extract filters once and reuse - more efficient
  const filters = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(search).filter(
          ([key, value]) => key !== "term" && value !== undefined
        )
      ),
    [search]
  );

  // Hoist the sorted filter entries to avoid duplicate sorting
  const sortedFilterEntries = useMemo(
    () => Object.entries(filters).sort((a, b) => a[0].localeCompare(b[0])),
    [filters]
  );

  // Flatten sorted entries to a stable string for query keys
  const filterEntriesKey = useMemo(
    () =>
      sortedFilterEntries
        .map(([k, v]) =>
          Array.isArray(v) ? `${k}:${v.join(",")}` : `${k}:${v}`
        )
        .join("|"),
    [sortedFilterEntries]
  );

  // Helper function to get array values from search params - now uses filters
  const getArrayParam = useCallback(
    (key: FilterCategory): string[] => {
      const value = filters[key];
      if (Array.isArray(value)) return value;
      if (typeof value === "string") return [value];
      return [];
    },
    [filters]
  );

  // Create memoized selected filters object - DRY approach using FilterCategory type
  const selectedFilters = useMemo(() => {
    // Create an empty result object with default empty arrays for all categories
    const result: Record<FilterCategory, string[]> = {
      brand: [],
      gpuModel: [],
      processorModel: [],
      ramType: [],
      ram: [],
      storageType: [],
      storageCapacity: [],
      stockStatus: [],
      screenSize: [],
      screenResolution: [],
      processorBrand: [],
      gpuBrand: [],
      graphicsType: [],
      backlightType: [],
      refreshRate: [],
      vram: [],
      year: [],
      model: [],
      shortDesc: [],
      tags: [],
      minPrice: [], // <-- changed
      maxPrice: [], // <-- changed
    };

    if (filters && Object.keys(filters).length > 0) {
      // Safely populate with available filter values
      Object.keys(filters).forEach((key) => {
        // Only set values for valid filter categories
        if (key in result) {
          result[key as FilterCategory] = getArrayParam(key as FilterCategory);
        }
      });
    }

    return result;
  }, [filters, getArrayParam]);

  // Function to toggle a filter value in or out
  const toggleFilter = useCallback(
    (category: FilterCategory, value: string) => {
      const currentValues = getArrayParam(category);

      // Create new array only once with a single operation
      const newValues = currentValues.includes(value)
        ? currentValues.filter((v) => v !== value)
        : [...currentValues, value];

      navigate({
        search: (prev) => ({
          ...prev,
          [category]: newValues.length > 0 ? newValues : undefined,
        }),
        replace: false,
      });
    },
    [getArrayParam, navigate]
  );

  // Function to set search term
  const setSearchTerm = useCallback(
    (term: string) => {
      navigate({
        search: (prev) => ({
          ...prev,
          term: term || undefined,
        }),
        replace: true,
      });
    },
    [navigate]
  );

  // Reset all filters
  const resetFilters = useCallback(() => {
    navigate({
      search: {},
      replace: true,
    });
  }, [navigate]);

  // Add this function inside useNewSearch:
  const setPriceRange = useCallback(
    (min: number, max: number) => {
      navigate({
        search: (prev) => ({
          ...prev,
          minPrice: min !== 500 ? String(min) : undefined,
          maxPrice: max !== 5000 ? String(max) : undefined,
        }),
        replace: false,
      });
    },
    [navigate]
  );

  // Server fn input; zod on the server wraps single values and coerces numbers.
  // "tags" is the URL key, the server filter is "tag".
  const searchInput = useMemo(() => {
    const { tags, ...rest } = filters;
    return { ...rest, tag: tags, term: term || undefined };
  }, [filters, term]);

  // Simplified and flattened query keys - more efficient for React Query's cache comparison
  const filterQueryKey = useMemo(
    () => ["filterOptions", term, filterEntriesKey],
    [term, filterEntriesKey]
  );

  const laptopQueryKey = useMemo(
    () => ["laptopSearch", term, filterEntriesKey],
    [term, filterEntriesKey]
  );

  // Consistent caching settings for both queries
  const cacheConfig = {
    staleTime: 5000, // Keep data fresh for 5 seconds to prevent unnecessary refetches
    // keepPreviousData: true, // Keep displaying previous results while fetching new ones
  };

  // Query for filter options
  const {
    data: filterOptions,
    isLoading: isLoadingFilters,
    error: filterError,
    isFetched: isFilterFetched,
    isPending: isFilterPending,
    isRefetching: isFilterRefetching,
  } = useQuery({
    queryKey: filterQueryKey,
    queryFn: () => getFilterOptions({ data: searchInput }),
    ...cacheConfig,
  });

  // Query for laptops (now paginated)
  const {
    data: paginated,
    isLoading,
    error,
    refetch,
    isFetched,
    isPending,
    isRefetching,
  } = useQuery({
    queryKey: [...laptopQueryKey, page, limit],
    queryFn: () => searchLaptops({ data: { ...searchInput, page, limit } }),
    ...cacheConfig,
  });

  const laptops = paginated?.data ?? [];
  const total = paginated?.total ?? 0;
  const pageCount = paginated?.pageCount ?? 1;

  return {
    searchTerm: term,
    setSearchTerm,
    selectedFilters,
    toggleFilter,
    resetFilters,
    filterOptions,
    laptops,
    total,
    page,
    setPage,
    limit,
    setLimit,
    pageCount,
    isLoadingFilters,
    filterError,
    isLoading,
    error,
    refetch,
    isFilterFetched,
    isFilterPending,
    isFilterRefetching,
    isFetched,
    isPending,
    isRefetching,
    setPriceRange,
  };
}
