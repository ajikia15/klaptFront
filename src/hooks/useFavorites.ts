import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { addFavorite, isFavorite, listMyFavorites, removeFavorite } from "@/server/favorites";

export function useFavoriteStatus(laptopId: number) {
  return useQuery({
    queryKey: ["favorites", laptopId],
    queryFn: () => isFavorite({ data: { laptopId } }),
    enabled: laptopId > 0,
  });
}

// Full laptops, not just ids.
export function useListFavorites() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ["favorites"],
    queryFn: () => listMyFavorites(),
    enabled: isAuthenticated,
  });
}

function useToggle(fn: typeof addFavorite | typeof removeFavorite) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (laptopId: number) => fn({ data: { laptopId } }),
    onSuccess: (favorite, laptopId) => {
      queryClient.setQueryData(["favorites", laptopId], favorite);
      queryClient.invalidateQueries({ queryKey: ["favorites"], exact: true });
    },
  });
}

export const useAddToFavorites = () => useToggle(addFavorite);
export const useRemoveFromFavorites = () => useToggle(removeFavorite);
