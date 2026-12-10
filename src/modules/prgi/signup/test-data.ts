import { mergeRuntimeOverrides, readRuntimeOverrides } from "../../../config/runtime-data";
import { readModuleRuntimeData } from "../../../config/module-runtime-data";

export interface SignupRegistrationData {
  testId: string;
  enabled?: boolean;
  role: string;
  dob: string;
  email: string;
  mobile: string;
  emailOtp?: string;
  mobileOtp?: string;
  captcha?: string;
}

export interface SignupTestData {
  registrations: SignupRegistrationData[];
}

const registrations: SignupRegistrationData[] = [
  {
    "testId": "TC_SIGNUP_003",
    "enabled": true,
    "role": "Owner/Applicant - Owner of Newspapers and Periodicals",
    "dob": "1990-01-15",
    "email": "rni.Owner.${timestamp}@gmail.com",
    "mobile": "97${random10}",
    "emailOtp": "",
    "mobileOtp": "",
    "captcha": ""
  },
  {
    "testId": "TC_SIGNUP_001",
    "enabled": false,
    "role": "Printer/Keeper Owner of Printing Press",
    "dob": "1995-06-09",
    "email": "rni.signup.${timestamp}@gmail.com",
    "mobile": "98${random10}",
    "emailOtp": "",
    "mobileOtp": "",
    "captcha": ""
  },
  {
    "testId": "TC_SIGNUP_002",
    "enabled": false,
    "role": "Chartered Accountant",
    "dob": "1990-01-15",
    "email": "rni.ca.${timestamp}@gmail.com",
    "mobile": "97${random10}",
    "emailOtp": "",
    "mobileOtp": "",
    "captcha": ""
  },
 ];

export function getDefaultSignupTestData(): SignupTestData {
  return {
    registrations: registrations.map((registration) => ({ ...registration })),
  };
}

const signupRuntimeOverrides = readRuntimeOverrides().signup;

export function getSignupTestData(): SignupTestData {
  const shared = mergeRuntimeOverrides(getDefaultSignupTestData(), signupRuntimeOverrides);
  const moduleData = readModuleRuntimeData("signup").signup;
  return moduleData && typeof moduleData === "object"
    ? mergeRuntimeOverrides(shared, moduleData as Partial<SignupTestData>)
    : shared;
}
