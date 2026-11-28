import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { getFilterOptions, searchLaptops } from "@/server/laptops";

interface SelectedFilters {
  brand: string[];
  gpuModel: string[];
  processorModel: string[];
  ramType: string[];
  ram: string[];
  storageType: string[];
  storageCapacity: string[];
  stockStatus: string[];
  screenSize: string[];
  screenResolution: string[];
  processorBrand: string[];
  gpuBrand: string[];
  graphicsType: string[];
  backlightType: string[];
  refreshRate: string[];
  vram: string[];
  year: string[];
  model: string[];
  shortDesc: string[];
  tags: string[];
}

export function useSearchLaptops(initialTerm: string = "") {
  const [searchTerm, setSearchTerm] = useState(initialTerm);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10); // Default limit, adjust as needed

  // Initialize selected filters
  const [selectedFilters, setSelectedFilters] = useState<SelectedFilters>({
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
  });

  // "tags" is the UI key; the server filter is "tag".
  const toFilters = () => {
    const { tags, ...rest } = selectedFilters;
    return { ...rest, tag: tags, term: searchTerm || undefined };
  };

  const {
    data: filterOptions,
    isLoading: isLoadingFilters,
    error: filterError,
    refetch: refetchFilters,
    isFetched: isFilterFetched,
    isPending: isFilterPending,
    isRefetching: isFilterRefetching,
  } = useQuery({
    queryKey: ["filterOptions", searchTerm, JSON.stringify(selectedFilters)],
    queryFn: () => getFilterOptions({ data: toFilters() }),
    notifyOnChangeProps: ["data", "error", "isLoading"],
  });

  const {
    data: paginated,
    isLoading,
    error,
    refetch,
    isFetched,
    isPending,
    isRefetching,
  } = useQuery({
    queryKey: [
      "laptopSearch",
      searchTerm,
      JSON.stringify(selectedFilters),
      page,
      limit,
    ],
    queryFn: () => searchLaptops({ data: { ...toFilters(), page, limit } }),
    notifyOnChangeProps: ["data", "error", "isLoading"],
  });

  // Toggle filter - add delay before refetching to allow for UI updates
  const toggleFilter = (category: keyof SelectedFilters, value: string) => {
    setSelectedFilters((prev) => {
      const newFilters = { ...prev };
      const index = newFilters[category].indexOf(value);

      if (index === -1) {
        // Add the filter
        newFilters[category] = [...newFilters[category], value];
      } else {
        // Remove the filter
        newFilters[category] = newFilters[category].filter((v) => v !== value);
      }

      return newFilters;
    });
    setPage(1); // Reset to first page on filter change
  };

  const resetFilters = () => {
    setSelectedFilters({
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
    });
    setSearchTerm("");
    setPage(1);
  };

  // This is critical - we need to refetch when filters change
  useEffect(() => {
    // Important: This ensures consistency between filters and results
    Promise.all([refetch(), refetchFilters()]);
  }, [selectedFilters, refetch, refetchFilters]);

  // Update search term from URL
  useEffect(() => {
    if (initialTerm !== searchTerm) {
      setSearchTerm(initialTerm);
    }
  }, [initialTerm]);

  return {
    searchTerm,
    setSearchTerm,
    selectedFilters,
    filterOptions,
    laptops: paginated?.data ?? [],
    total: paginated?.total ?? 0,
    page: paginated?.page ?? page,
    setPage,
    limit,
    setLimit,
    pageCount: paginated?.pageCount ?? 1,
    isLoadingFilters,
    filterError,
    isLoading,
    error,
    toggleFilter,
    refetch,
    isFilterFetched,
    isFilterPending,
    isFilterRefetching,
    isFetched,
    isPending,
    isRefetching,
    resetFilters,
  };
}
