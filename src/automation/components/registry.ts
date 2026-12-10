import type { Page } from "@playwright/test";
import type { EngineOptions } from "../../playwright/UniversalFormEngine";
import { PrgiFormComponent } from "./form.component";
import { PrgiDropdownComponent } from "./dropdown.component";
import { PrgiDocumentComponent } from "./document.component";
import { PrgiNavigationComponent } from "./navigation.component";
import { PrgiEsignComponent } from "./esign.component";

export class PrgiComponentRegistry {
  readonly forms: PrgiFormComponent;
  readonly dropdowns: PrgiDropdownComponent;
  readonly documents: PrgiDocumentComponent;
  readonly navigation: PrgiNavigationComponent;
  readonly esign: PrgiEsignComponent;

  constructor(page: Page, options: EngineOptions = {}) {
    this.forms = new PrgiFormComponent(page, options);
    this.dropdowns = new PrgiDropdownComponent(page);
    this.documents = new PrgiDocumentComponent(page);
    this.navigation = new PrgiNavigationComponent(page);
    this.esign = new PrgiEsignComponent(page);
  }
}
