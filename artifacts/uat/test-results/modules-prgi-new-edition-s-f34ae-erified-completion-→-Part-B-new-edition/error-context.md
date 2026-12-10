# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: modules\prgi\new-edition\specs\Prgi.webapplication.new.edition.spec.ts >> Owner - New Edition → Registration Part-A → Part-B >> Login → New Edition → Part-A → verified completion → Part-B
- Location: src\modules\prgi\new-edition\specs\Prgi.webapplication.new.edition.spec.ts:7:13

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('button').filter({ hasText: /^Acknowledge$/ }).last()
Expected: visible
Timeout: 30000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 30000ms
  - waiting for locator('button').filter({ hasText: /^Acknowledge$/ }).last()

```

```yaml
- region "Important notice":
  - text: Important Notice The Bharatkosh portal may experience intermittent service fluctuations.If your payment has been processed but you have not received a confirmation, please do not make the payment again. Kindly wait for 4–6 hours for the payment status to be updated.We sincerely apologize for any inconvenience caused and appreciate your patience and cooperation. The Bharatkosh portal may experience intermittent service fluctuations.If your payment has been processed but you have not received a confirmation, please do not make the payment again. Kindly wait for 4–6 hours for the payment status to be updated.We sincerely apologize for any inconvenience caused and appreciate your patience and cooperation.
  - button "Pause announcements"
- button:
  - img
- navigation:
  - link "logo":
    - /url: "#"
    - img "logo"
  - paragraph: Hindustan Media Ventures Limited Owner/Applicant puran.bist@hindustantimes.com
  - button "Example icon-button with a menu":
    - img
- complementary:
  - list:
    - listitem:
      - link "Dashboard":
        - /url: javascript:void(0);
    - listitem:
      - link "New Registration PART – A (To be filled by Owner)":
        - /url: javascript:void(0);
    - listitem:
      - link "New Registration PART – B (To be filled by Publisher)":
        - /url: javascript:void(0);
    - listitem:
      - link "Invite Publisher":
        - /url: javascript:void(0);
    - listitem:
      - link "Change Password":
        - /url: javascript:void(0);
    - listitem:
      - link "User Manual":
        - /url: javascript:void(0);
    - listitem:
      - link "Updates For Publishers":
        - /url: https://prgi.gov.in/updates/updates-for-publishers
    - listitem:
      - link "Press & Registration of Periodicals Act, 2023":
        - /url: https://prgi.gov.in/about-us/prp-act-2023
    - listitem:
      - link "Press & Registration of Periodicals Rules, 2024":
        - /url: https://prgi.gov.in/about-us/newspaper-central
- heading "Registration Part A List" [level=4]
- list:
  - listitem:
    - link "Dashboard":
      - /url: "#/auth/dashboard"
  - listitem: "> Registration Part A List"
- button "Add New"
- table:
  - rowgroup:
    - row "Sr. No. Title Edition Name of the Owner State Publisher Name Place of Publication Status Action":
      - columnheader "Sr. No."
      - columnheader "Title":
        - text: Title
        - img
      - columnheader "Edition":
        - text: Edition
        - img
      - columnheader "Name of the Owner":
        - text: Name of the Owner
        - img
      - columnheader "State":
        - text: State
        - img
      - columnheader "Publisher Name":
        - text: Publisher Name
        - img
      - columnheader "Place of Publication":
        - text: Place of Publication
        - img
      - columnheader "Status":
        - text: Status
        - img
      - columnheader "Action"
  - rowgroup:
    - row "1 HINDUSTAN Edition 1 Hindustan Media Ventures Limited Delhi Rajeev Beotra Mathura Registered with PRGI ":
      - cell "1"
      - cell "HINDUSTAN"
      - cell "Edition 1"
      - cell "Hindustan Media Ventures Limited"
      - cell "Delhi"
      - cell "Rajeev Beotra"
      - cell "Mathura"
      - cell "Registered with PRGI"
      - cell ""
    - row "2 HINDUSTAN Edition 1 Hindustan Media Ventures Limited Delhi Rajeev Beotra Faizabad Registered with PRGI ":
      - cell "2"
      - cell "HINDUSTAN"
      - cell "Edition 1"
      - cell "Hindustan Media Ventures Limited"
      - cell "Delhi"
      - cell "Rajeev Beotra"
      - cell "Faizabad"
      - cell "Registered with PRGI"
      - cell ""
    - row "3 HINDUSTAN Edition 1 Hindustan Media Ventures Limited Delhi Rajeev Beotra Jhansi Registered with PRGI ":
      - cell "3"
      - cell "HINDUSTAN"
      - cell "Edition 1"
      - cell "Hindustan Media Ventures Limited"
      - cell "Delhi"
      - cell "Rajeev Beotra"
      - cell "Jhansi"
      - cell "Registered with PRGI"
      - cell ""
    - row "4 HINDUSTAN New Title Hindustan Media Ventures Limited Uttar Pradesh Hindustan Media Ventures Limited Kanpur Nagar Registered with PRGI  New Edition":
      - cell "4"
      - cell "HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Uttar Pradesh"
      - cell "Hindustan Media Ventures Limited"
      - cell "Kanpur Nagar"
      - cell "Registered with PRGI"
      - cell " New Edition":
        - text: 
        - button "New Edition"
    - row "5 HINDUSTAN New Title Hindustan Media Ventures Limited Bihar Hindustan Media Ventures Limited Patna Registered with PRGI  New Edition":
      - cell "5"
      - cell "HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Bihar"
      - cell "Hindustan Media Ventures Limited"
      - cell "Patna"
      - cell "Registered with PRGI"
      - cell " New Edition":
        - text: 
        - button "New Edition"
    - row "6 RAVIVASRIYA HINDUSTAN New Title Hindustan Media Ventures Limited Uttar Pradesh Hindustan Media Ventures Limited Moradabad Ceased ":
      - cell "6"
      - cell "RAVIVASRIYA HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Uttar Pradesh"
      - cell "Hindustan Media Ventures Limited"
      - cell "Moradabad"
      - cell "Ceased"
      - cell ""
    - row "7 KADAMBINI New Title Hindustan Media Ventures Limited Delhi Hindustan Media Ventures Limited New Delhi Cancelled ":
      - cell "7"
      - cell "KADAMBINI"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Delhi"
      - cell "Hindustan Media Ventures Limited"
      - cell "New Delhi"
      - cell "Cancelled"
      - cell ""
    - row "8 HINDUSTAN New Title Hindustan Media Ventures Limited Uttar Pradesh Hindustan Media Ventures Limited Moradabad Saved ":
      - cell "8"
      - cell "HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Uttar Pradesh"
      - cell "Hindustan Media Ventures Limited"
      - cell "Moradabad"
      - cell "Saved"
      - cell ""
    - row "9 HINDUSTAN New Title Hindustan Media Ventures Limited Jharkhand Hindustan Media Ventures Limited Ranchi Saved ":
      - cell "9"
      - cell "HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Jharkhand"
      - cell "Hindustan Media Ventures Limited"
      - cell "Ranchi"
      - cell "Saved"
      - cell ""
    - row "10 RAVIVASRIYA HINDUSTAN New Title Hindustan Media Ventures Limited Jharkhand Hindustan Media Ventures Limited Deoghar Cancelled ":
      - cell "10"
      - cell "RAVIVASRIYA HINDUSTAN"
      - cell "New Title"
      - cell "Hindustan Media Ventures Limited"
      - cell "Jharkhand"
      - cell "Hindustan Media Ventures Limited"
      - cell "Deoghar"
      - cell "Cancelled"
      - cell ""
- button "First Page" [disabled]
- button "Previous Page" [disabled]
- button "1"
- button "2"
- button "3"
- button "4"
- button "5"
- button "Next Page"
- button "Last Page"
- combobox "Rows per page": "10"
- button "dropdown trigger"
- img
```

# Test source

```ts
  1552 | 
  1553 | export async function clickNewEditionConfirm(
  1554 |     page: Page
  1555 | ): Promise<Page> {
  1556 | 
  1557 |     console.log(
  1558 |         "[NEW EDITION] Searching Confirm inside PrimeNG popup"
  1559 |     );
  1560 | 
  1561 |     const popup = page.locator(
  1562 |         ModuleSelectors.S0061
  1563 |     ).last();
  1564 | 
  1565 |     await expect(popup).toBeVisible({
  1566 |         timeout: 30000
  1567 |     });
  1568 | 
  1569 |     const confirmButton = popup
  1570 |         .locator(ModuleSelectors.S0020)
  1571 |         .filter({
  1572 |             hasText: /^Confirm$/i
  1573 |         })
  1574 |         .last();
  1575 | 
  1576 |     await expect(confirmButton).toBeVisible({
  1577 |         timeout: 30000
  1578 |     });
  1579 | 
  1580 |     const enabled =
  1581 |         await confirmButton.isEnabled();
  1582 | 
  1583 |     console.log(
  1584 |         `[NEW EDITION] Confirm enabled: ${enabled}`
  1585 |     );
  1586 | 
  1587 |     if (!enabled) {
  1588 | 
  1589 |         console.log(
  1590 |             "[NEW EDITION] Confirm is disabled. Popup validation is not complete."
  1591 |         );
  1592 | 
  1593 |         const popupText =
  1594 |             await popup.innerText()
  1595 |                 .catch(() => "");
  1596 | 
  1597 |         console.log(
  1598 |             `[NEW EDITION] Popup content:\n${popupText}`
  1599 |         );
  1600 | 
  1601 |         throw new Error(
  1602 |             "[NEW EDITION] Confirm button is disabled. A mandatory PrimeNG field is probably not selected."
  1603 |         );
  1604 |     }
  1605 | 
  1606 |     await confirmButton.scrollIntoViewIfNeeded();
  1607 | 
  1608 |     try {
  1609 | 
  1610 |         await confirmButton.click({
  1611 |             timeout: 15000
  1612 |         });
  1613 | 
  1614 |         console.log(
  1615 |             "[NEW EDITION] Confirm clicked normally"
  1616 |         );
  1617 | 
  1618 |     } catch {
  1619 | 
  1620 |         console.log(
  1621 |             "[NEW EDITION] Normal click failed. Trying force click."
  1622 |         );
  1623 | 
  1624 |         await confirmButton.click({
  1625 |             timeout: 10000,
  1626 |             force: true
  1627 |         });
  1628 | 
  1629 |         console.log(
  1630 |             "[NEW EDITION] Confirm force-clicked"
  1631 |         );
  1632 |     }
  1633 | 
  1634 |     await page.waitForTimeout(1500);
  1635 | 
  1636 |     return page;
  1637 | }
  1638 | 
  1639 | export async function clickNewEditionAcknowledge(
  1640 |     page: Page
  1641 | ): Promise<void> {
  1642 | 
  1643 |     console.log("[NEW EDITION] Searching exact Acknowledge button");
  1644 | 
  1645 |     const acknowledgeButton = page
  1646 |         .locator(ModuleSelectors.S0020)
  1647 |         .filter({
  1648 |             hasText: /^Acknowledge$/
  1649 |         })
  1650 |         .last();
  1651 | 
> 1652 |     await expect(acknowledgeButton).toBeVisible({
       |                                     ^ Error: expect(locator).toBeVisible() failed
  1653 |         timeout: 30000
  1654 |     });
  1655 | 
  1656 |     await acknowledgeButton.scrollIntoViewIfNeeded();
  1657 | 
  1658 |     console.log(
  1659 |         `[NEW EDITION] Acknowledge visible: ${await acknowledgeButton.isVisible()}`
  1660 |     );
  1661 | 
  1662 |     console.log(
  1663 |         `[NEW EDITION] Acknowledge enabled: ${await acknowledgeButton.isEnabled()}`
  1664 |     );
  1665 | 
  1666 |     try {
  1667 | 
  1668 |         await acknowledgeButton.click({
  1669 |             timeout: 15000
  1670 |         });
  1671 | 
  1672 |         console.log(
  1673 |             "[NEW EDITION] Acknowledge clicked normally"
  1674 |         );
  1675 | 
  1676 |     } catch {
  1677 | 
  1678 |         console.log(
  1679 |             "[NEW EDITION] Normal Acknowledge click failed. Using DOM click."
  1680 |         );
  1681 | 
  1682 |         await acknowledgeButton.evaluate(
  1683 |             (button: HTMLElement) => {
  1684 |                 button.scrollIntoView({
  1685 |                     block: "center",
  1686 |                     inline: "center"
  1687 |                 });
  1688 | 
  1689 |                 button.click();
  1690 |             }
  1691 |         );
  1692 | 
  1693 |         console.log(
  1694 |             "[NEW EDITION] Acknowledge DOM-clicked"
  1695 |         );
  1696 |     }
  1697 | 
  1698 |     await page.waitForTimeout(1500);
  1699 | 
  1700 |     console.log(
  1701 |         `[NEW EDITION] Acknowledge completed: ${page.url()}`
  1702 |     );
  1703 | }
  1704 | 
  1705 | export interface RegistrationViewDetails {
  1706 |     state: string;
  1707 |     language: string;
  1708 |     pincode: string;
  1709 | }
  1710 | 
  1711 | export async function clickLastTitleVerificationView(
  1712 |     page: Page
  1713 | ): Promise<RegistrationViewDetails> {
  1714 | 
  1715 |     console.log(
  1716 |         "[DASHBOARD] Searching for View icons..."
  1717 |     );
  1718 | 
  1719 |     const viewIcons =
  1720 |         page.locator(
  1721 |             ModuleSelectors.S0063
  1722 |         );
  1723 | 
  1724 |     const count =
  1725 |         await viewIcons.count();
  1726 | 
  1727 |     console.log(
  1728 |         `[DASHBOARD] View icons found: ${count}`
  1729 |     );
  1730 | 
  1731 |     if (count === 0) {
  1732 |         throw new Error(
  1733 |             "No View icons found in New Registration PART-A list."
  1734 |         );
  1735 |     }
  1736 | 
  1737 |     const lastViewIcon =
  1738 |         viewIcons.last();
  1739 | 
  1740 |     await expect(lastViewIcon)
  1741 |         .toBeVisible({
  1742 |             timeout: 15000
  1743 |         });
  1744 | 
  1745 |     await lastViewIcon.scrollIntoViewIfNeeded();
  1746 | 
  1747 |     console.log(
  1748 |         `[DASHBOARD] Clicking last View icon: ${count}`
  1749 |     );
  1750 | 
  1751 |     const beforeUrl = page.url();
  1752 |     await safeClickVerified(
```