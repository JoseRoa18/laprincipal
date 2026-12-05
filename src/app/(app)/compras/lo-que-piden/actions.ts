"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseInput, runAction } from "@/lib/action";
import { assertRole } from "@/lib/auth-guards";
import { deleteProductRequest } from "@/modules/requests/application/requests";

export async function deleteProductRequestAction(id: string) {
  return runAction(async () => {
    const user = await assertRole("admin");
    const result = await deleteProductRequest({ requestId: parseInput(z.uuid("Anotación inválida"), id), userId: user.id });
    revalidatePath("/compras/lo-que-piden");
    return result;
  });
}
