"use client";

import { createContext, useContext } from "react";

export const PhysicalSearch = createContext("");
export const usePhysicalSearch = () => useContext(PhysicalSearch);
