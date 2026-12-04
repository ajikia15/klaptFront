import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { createLaptop, updateLaptop } from "@/server/laptops";

type FormStatus = "idle" | "submitting" | "success" | "error";

// Creates a listing, or updates it when `laptopId` is given.
export function useSaveListing(laptopId?: number) {
  const [formStatus, setFormStatus] = useState<FormStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose form values, zod checks them server side
  const saveListing = async (formData: Record<string, any>) => {
    try {
      setFormStatus("submitting");
      // ponytail: form values are loosely typed; the server fn's zod validator is the real check.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
      const data: any = {
        ...formData,
        price: parseFloat(formData.price),
        cores: parseInt(formData.cores),
        threads: parseInt(formData.threads),
        year: parseInt(formData.year),
        competitorPrice: formData.competitorPrice ? parseInt(formData.competitorPrice) : null,
        images: formData.images?.length ? formData.images : ["https://placehold.co/800x600/111827/444?text=No+Image"],
      };
      const saved = laptopId ? await updateLaptop({ data: { id: laptopId, data } }) : await createLaptop({ data });
      await queryClient.invalidateQueries({ queryKey: ["laptop"] });
      await queryClient.invalidateQueries({ queryKey: ["laptopSearch"] });
      setFormStatus("success");
      setTimeout(() => navigate({ to: "/laptop/$laptopId", params: { laptopId: String(saved.id) } }), 1500);
    } catch (error) {
      setFormStatus("error");
      setErrorMessage(error instanceof Error ? error.message : "Failed to save listing");
    }
  };

  return { formStatus, errorMessage, saveListing };
}
