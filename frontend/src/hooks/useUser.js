import { useQuery } from "@tanstack/react-query";
import { authApi } from "../api/auth";

export const useUser = () => {
  const { data: user, isPending } = useQuery({ queryKey: ["me"], queryFn: authApi.getMe });

  return { user, isPending };
};
