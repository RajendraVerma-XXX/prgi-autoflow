# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: modules\prgi\new-edition\specs\Prgi.webapplication.new.edition.spec.ts >> Owner - New Edition → Registration Part-A → Part-B >> Login → New Edition → Part-A → verified completion → Part-B
- Location: src\modules\prgi\new-edition\specs\Prgi.webapplication.new.edition.spec.ts:7:13

# Error details

```
Error: [VIEW] A valid six-digit pincode could not be extracted from the Title Verification details.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic:
    - generic:
      - region "Important notice" [ref=e2]:
        - generic [ref=e3]:
          - img [ref=e5]: volume_up
          - generic [ref=e6]: Important Notice
        - generic [ref=e8]:
          - generic [ref=e9]: The Bharatkosh portal may experience intermittent service fluctuations.If your payment has been processed but you have not received a confirmation, please do not make the payment again. Kindly wait for 4–6 hours for the payment status to be updated.We sincerely apologize for any inconvenience caused and appreciate your patience and cooperation.
          - generic [ref=e11]: The Bharatkosh portal may experience intermittent service fluctuations.If your payment has been processed but you have not received a confirmation, please do not make the payment again. Kindly wait for 4–6 hours for the payment status to be updated.We sincerely apologize for any inconvenience caused and appreciate your patience and cooperation.
        - button "Pause announcements" [ref=e13] [cursor=pointer]:
          - img [ref=e14]: pause
      - generic [ref=e16]:
        - button [ref=e17] [cursor=pointer]:
          - img [ref=e19]
        - navigation [ref=e24]:
          - generic [ref=e26]:
            - link "logo" [ref=e29] [cursor=pointer]:
              - /url: "#"
              - img "logo" [ref=e30]
            - generic [ref=e32]:
              - paragraph [ref=e33]:
                - text: Hindustan Media Ventures Limited
                - generic "Owner/Applicant" [ref=e34]
                - generic "puran.bist@hindustantimes.com" [ref=e35]
              - button "Example icon-button with a menu" [ref=e36] [cursor=pointer]:
                - img [ref=e37]
      - generic [ref=e40]:
        - complementary [ref=e45]:
          - list [ref=e47]:
            - listitem [ref=e48]:
              - link "Dashboard" [ref=e49] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e51]: home
                - generic [ref=e52]: Dashboard
            - listitem [ref=e53]:
              - link "New Registration PART – A (To be filled by Owner)" [ref=e54] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e56]: format_list_numbered
                - generic [ref=e57]: New Registration PART – A (To be filled by Owner)
            - listitem [ref=e58]:
              - link "New Registration PART – B (To be filled by Publisher)" [ref=e59] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e61]: format_list_numbered
                - generic [ref=e62]: New Registration PART – B (To be filled by Publisher)
            - listitem [ref=e63]:
              - link "Invite Publisher" [ref=e64] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e66]: person_add
                - generic [ref=e67]: Invite Publisher
            - listitem [ref=e68]:
              - link "Change Password" [ref=e69] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e71]: vpn_key
                - generic [ref=e72]: Change Password
            - listitem [ref=e73]:
              - link "User Manual" [ref=e74] [cursor=pointer]:
                - /url: javascript:void(0);
                - img [ref=e76]: menu_book
                - generic [ref=e77]: User Manual
            - listitem [ref=e78]:
              - link "Updates For Publishers" [ref=e79] [cursor=pointer]:
                - /url: https://prgi.gov.in/updates/updates-for-publishers
                - img [ref=e81]: notifications
                - generic [ref=e82]: Updates For Publishers
            - listitem [ref=e83]:
              - link "Press & Registration of Periodicals Act, 2023" [ref=e84] [cursor=pointer]:
                - /url: https://prgi.gov.in/about-us/prp-act-2023
                - img [ref=e86]: policy
                - generic [ref=e87]: Press & Registration of Periodicals Act, 2023
            - listitem [ref=e88]:
              - link "Press & Registration of Periodicals Rules, 2024" [ref=e89] [cursor=pointer]:
                - /url: https://prgi.gov.in/about-us/newspaper-central
                - img [ref=e91]: policy
                - generic [ref=e92]: Press & Registration of Periodicals Rules, 2024
        - generic [ref=e94]:
          - generic [ref=e97]:
            - generic [ref=e99]:
              - heading "Registration Part A" [level=4] [ref=e100]
              - list [ref=e101]:
                - listitem [ref=e102]:
                  - link "Dashboard" [ref=e103] [cursor=pointer]:
                    - /url: "#/auth/dashboard"
                - listitem [ref=e104]:
                  - text: ">"
                  - link "Registration Part A List" [ref=e105] [cursor=pointer]:
                    - /url: "#/auth/publisher/title-verification/title-verification-list"
                - listitem [ref=e106]: "> Registration Part A"
            - generic [ref=e109]:
              - generic [ref=e115]:
                - button "Download" [ref=e117] [cursor=pointer]:
                  - img [ref=e118]: vertical_align_bottom
                  - text: Download
                - radiogroup "Select an option" [ref=e121]:
                  - generic:
                    - generic:
                      - generic:
                        - radio [checked] [disabled]
                  - generic [ref=e122]: New Registration
                  - generic:
                    - generic:
                      - generic:
                        - radio [disabled]
                  - generic [ref=e123]: Already Verified Title
                - generic [ref=e128]: Owner Details
                - generic [ref=e129]:
                  - generic [ref=e130]:
                    - generic [ref=e131]: Name of Owner (In English)
                    - generic [ref=e133]: HINDUSTAN MEDIA VENTURES LIMITED
                  - generic [ref=e134]:
                    - generic [ref=e135]: Name of Owner (In Hindi)
                    - generic [ref=e137]: HINDUSTAN MEDIA VENTURES LIMITED
                  - generic [ref=e139]: Mobile No.
                  - generic [ref=e142]: Email ID
                  - generic [ref=e145]: Pincode
                  - generic [ref=e147]:
                    - generic [ref=e148]: State
                    - generic [ref=e150]: Jharkhand
                  - generic [ref=e151]:
                    - generic [ref=e152]: District
                    - generic [ref=e154]: Deoghar
                  - generic [ref=e155]:
                    - generic [ref=e156]: City
                    - generic [ref=e158]: Deoghar
                  - generic [ref=e159]:
                    - generic [ref=e160]: Address (Building No./Shop No./Street No.)
                    - generic [ref=e162]: HINDUSTAN MEDIA VENTURES LIMITED,KALYAN BHAVAN,KUTCHEY ROAD, NEAR GANGA HOTEL,DEOGHAR - 814 112.JHARKHAND
                  - generic [ref=e164]: Photo ID Proof
                  - generic [ref=e167]: ID Proof Details
                  - generic [ref=e170]: ID Proof Document
                  - generic [ref=e172]:
                    - generic [ref=e173]: Nature of Ownership of Title (Individual / Non Individual)
                    - generic [ref=e175]: Non-Individual
                  - generic [ref=e176]:
                    - generic [ref=e177]: Category of Title
                    - generic [ref=e179]: Newspaper
                  - generic [ref=e181]: Non Individual Owner (Society/Trust/Institute etc.)
                  - generic [ref=e184]: Registration No. of Non-Individual Owner
                  - generic [ref=e187]: Applicant Name
                  - generic [ref=e190]: Address
                  - generic [ref=e193]: Pincode
                  - generic [ref=e196]: State
                  - generic [ref=e199]: District
                  - generic [ref=e202]: City
                  - generic [ref=e204]:
                    - generic [ref=e205]: Whether Owner has any Foreign Direct Investment in the Business?
                    - generic [ref=e207]: "No"
                  - generic [ref=e208]:
                    - generic [ref=e209]: Percentage of Foreign Direct Investment
                    - generic [ref=e211]: N/A
                  - generic [ref=e212]:
                    - generic [ref=e213]: Foreign direct investment document
                    - generic [ref=e217]: N/A
                  - generic [ref=e218]:
                    - generic [ref=e219]: Whether the Proposed Title are same Titles of Foreign Periodical
                    - generic [ref=e221]: "No"
                  - generic [ref=e222]:
                    - generic [ref=e223]: Address Proof Document
                    - generic [ref=e225]: N/A
                  - generic [ref=e226]:
                    - generic [ref=e227]: Uploaded Address Proof Document
                    - generic [ref=e228]: N/A
                - generic [ref=e230]: Publisher Details
                - generic [ref=e231]:
                  - generic [ref=e232]:
                    - generic [ref=e233]: Name of Publisher In English (Individual or person authorized by Non-Individual Entity)
                    - generic [ref=e235]: HINDUSTAN MEDIA VENTURES LIMITED
                  - generic [ref=e236]:
                    - generic [ref=e237]: State
                    - generic [ref=e239]: Jharkhand
                  - generic [ref=e240]:
                    - generic [ref=e241]: District
                    - generic [ref=e243]: Deoghar
                  - generic [ref=e244]:
                    - generic [ref=e245]: City
                    - generic [ref=e247]: Deoghar
                  - generic [ref=e249]: Pincode
                  - generic [ref=e251]:
                    - generic [ref=e252]: Address (Building No./Shop No./Street No.)
                    - generic [ref=e254]: HINDUSTAN MEDIA VENTURES LIMITED,KALYAN BHAVAN,KUTCHEY ROAD, NEAR GANGA HOTEL,DEOGHAR - 814 112.JHARKHAND
                  - generic [ref=e256]: Email ID
                  - generic [ref=e259]: Mobile No.
                - generic [ref=e261]:
                  - generic [ref=e264]:
                    - heading "Share-holding pattern in the ownership (Individual/Non-Individual)" [level=4] [ref=e266]
                    - table [ref=e268]:
                      - rowgroup [ref=e277]:
                        - row "Sr. No. Name Address Position Share Value Relation Uploaded Document" [ref=e278]:
                          - columnheader "Sr. No." [ref=e279]
                          - columnheader "Name" [ref=e280]
                          - columnheader "Address" [ref=e281]
                          - columnheader "Position" [ref=e282]
                          - columnheader "Share Value" [ref=e283]
                          - columnheader "Relation" [ref=e284]
                          - columnheader "Uploaded Document" [ref=e285]
                      - rowgroup [ref=e286]:
                        - row "No record found" [ref=e287]:
                          - cell "No record found" [ref=e288]
                  - generic [ref=e290]: Periodical Details
                  - generic [ref=e292]: Pincode
                  - generic [ref=e294]:
                    - generic [ref=e295]: State of Proposed Periodical
                    - generic [ref=e297]: Jharkhand
                  - generic [ref=e298]:
                    - generic [ref=e299]: City/District of Proposed Periodical
                    - generic [ref=e301]: Deoghar
                  - generic [ref=e303]: Address
                  - generic [ref=e305]:
                    - generic [ref=e306]: Language in which Proposed Periodical is to be printed in each and every issue
                    - generic [ref=e309]: Hindi
                  - generic [ref=e310]:
                    - generic [ref=e311]: Periodicity of Proposed Periodical
                    - generic [ref=e313]: Weekly
                - generic [ref=e315]: Details of Proposed Titles
                - generic [ref=e316]:
                  - generic [ref=e317]:
                    - generic [ref=e318]: "The Name of Proposed Title should be written both in English and Hindi and also the meaning of the Title should be given in specified box:"
                    - table [ref=e322]:
                      - rowgroup [ref=e328]:
                        - row "Sr. No. Title in English Title in Hindi Meaning of Title In English" [ref=e329]:
                          - columnheader "Sr. No." [ref=e330]
                          - columnheader "Title in English" [ref=e331]
                          - columnheader "Title in Hindi" [ref=e332]
                          - columnheader "Meaning of Title In English" [ref=e333]
                      - rowgroup [ref=e334]:
                        - row "1 RAVIVASRIYA HINDUSTAN RAVIVASRIYA HINDUSTAN RAVIVASRIYA HINDUSTAN" [ref=e335]:
                          - cell "1" [ref=e336]
                          - cell "RAVIVASRIYA HINDUSTAN" [ref=e337]
                          - cell "RAVIVASRIYA HINDUSTAN" [ref=e338]
                          - cell "RAVIVASRIYA HINDUSTAN" [ref=e339]
                  - generic [ref=e340]:
                    - generic [ref=e341]: Does the Owner have any Title previously verified by PRGI
                    - generic [ref=e343]: "No"
                  - generic [ref=e345]: Affidavit Details (For Owner)
                  - generic [ref=e347]: Notary Registration No.
                  - generic [ref=e350]: Notary Name
                  - generic [ref=e353]: Address
                  - generic [ref=e356]: Pincode
                  - generic [ref=e359]: State
                  - generic [ref=e362]: District
                  - generic [ref=e365]: City
                  - generic [ref=e368]: Court Case Details
                  - table [ref=e373]:
                    - rowgroup [ref=e379]:
                      - row "Sr. No. Court Name Case No. Case Description" [ref=e380]:
                        - columnheader "Sr. No." [ref=e381]
                        - columnheader "Court Name" [ref=e382]
                        - columnheader "Case No." [ref=e383]
                        - columnheader "Case Description" [ref=e384]
                    - rowgroup
              - button "Close" [ref=e390] [cursor=pointer]:
                - generic [ref=e391]: Close
          - img [ref=e396]
```

# Test source

```ts
  1757 |         page.locator(
  1758 |             ModuleSelectors.S0063
  1759 |         );
  1760 | 
  1761 |     const count =
  1762 |         await viewIcons.count();
  1763 | 
  1764 |     console.log(
  1765 |         `[DASHBOARD] View icons found: ${count}`
  1766 |     );
  1767 | 
  1768 |     if (count === 0) {
  1769 |         throw new Error(
  1770 |             "No View icons found in New Registration PART-A list."
  1771 |         );
  1772 |     }
  1773 | 
  1774 |     const lastViewIcon =
  1775 |         viewIcons.last();
  1776 | 
  1777 |     await expect(lastViewIcon)
  1778 |         .toBeVisible({
  1779 |             timeout: 15000
  1780 |         });
  1781 | 
  1782 |     await lastViewIcon.scrollIntoViewIfNeeded();
  1783 | 
  1784 |     console.log(
  1785 |         `[DASHBOARD] Clicking last View icon: ${count}`
  1786 |     );
  1787 | 
  1788 |     const beforeUrl = page.url();
  1789 |     await safeClickVerified(
  1790 |         page,
  1791 |         lastViewIcon,
  1792 |         "Title Verification View",
  1793 |         async () => page.url() !== beforeUrl ||
  1794 |             await page.getByText(/registration details|printing press details/i).first().isVisible().catch(() => false),
  1795 |         15000
  1796 |     );
  1797 | 
  1798 |     await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => { });
  1799 | 
  1800 |     console.log(
  1801 |         `[DASHBOARD] Last View opened: ${page.url()}`
  1802 |     );
  1803 | 
  1804 |     console.log(
  1805 |         "[VIEW] Scanning opened registration details..."
  1806 |     );
  1807 | 
  1808 |     let state = "";
  1809 |     let pincode = "";
  1810 | 
  1811 |     const pincodeLabel = page.getByText(/^Pincode\s*:?\s*$/i).first();
  1812 | 
  1813 |     if (await pincodeLabel.count() > 0) {
  1814 |         pincode = await pincodeLabel.evaluate((label: HTMLElement) => {
  1815 |             let current: HTMLElement | null = label;
  1816 | 
  1817 |             for (let depth = 0; current && depth < 7; depth++, current = current.parentElement) {
  1818 |                 const inputs = Array.from(current.querySelectorAll("input, textarea")) as HTMLInputElement[];
  1819 |                 const inputValue = inputs
  1820 |                     .map(input => String(input.value || "").trim())
  1821 |                     .find(value => /^\d{6}$/.test(value));
  1822 | 
  1823 |                 if (inputValue) return inputValue;
  1824 | 
  1825 |                 const text = String(current.innerText || "").replace(/\s+/g, " ").trim();
  1826 |                 if (/pincode/i.test(text)) {
  1827 |                     const match = text.match(/pincode\s*:?\s*(\d{6})/i) ||
  1828 |                         text.match(/\b(\d{6})\b/);
  1829 |                     if (match) return match[1];
  1830 |                 }
  1831 |             }
  1832 | 
  1833 |             return "";
  1834 |         }).catch(() => "");
  1835 |     }
  1836 | 
  1837 |     if (!pincode) {
  1838 |         const pageText = await page.locator(ModuleSelectors.S0002).innerText().catch(() => "");
  1839 |         const lines = pageText.split(/\r?\n/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  1840 |         const labelIndex = lines.findIndex(line => /^Pincode\s*:?$/i.test(line));
  1841 | 
  1842 |         if (labelIndex >= 0) {
  1843 |             const nextLine = lines.slice(labelIndex + 1, labelIndex + 4).find(line => /^\d{6}$/.test(line));
  1844 |             pincode = nextLine || "";
  1845 |         }
  1846 | 
  1847 |         if (!pincode) {
  1848 |             const match = pageText.match(/Pincode\s*:?\s*(\d{6})/i);
  1849 |             pincode = match?.[1] || "";
  1850 |         }
  1851 |     }
  1852 | 
  1853 |     pincode = pincode.replace(/\D/g, "").slice(0, 6);
  1854 |     console.log(`[VIEW] Extracted Pincode: ${pincode || "NOT FOUND"}`);
  1855 | 
  1856 |     if (!/^\d{6}$/.test(pincode)) {
> 1857 |         throw new Error("[VIEW] A valid six-digit pincode could not be extracted from the Title Verification details.");
       |               ^ Error: [VIEW] A valid six-digit pincode could not be extracted from the Title Verification details.
  1858 |     }
  1859 | 
  1860 |     const stateField =
  1861 |         page.locator(ModuleSelectors.S0065)
  1862 |             .filter({
  1863 |                 hasText: /^State$/i
  1864 |             })
  1865 |             .first();
  1866 | 
  1867 |     if (await stateField.count() > 0) {
  1868 | 
  1869 |         const stateText =
  1870 |             (
  1871 |                 await stateField
  1872 |                     .innerText()
  1873 |                     .catch(() => "")
  1874 |             )
  1875 |                 .replace(/\s+/g, " ")
  1876 |                 .trim();
  1877 | 
  1878 |         console.log(
  1879 |             "[VIEW] State field:",
  1880 |             stateText
  1881 |         );
  1882 | 
  1883 |         const stateInput =
  1884 |             stateField.locator(
  1885 |                 ModuleSelectors.S0064
  1886 |             ).first();
  1887 | 
  1888 |         if (await stateInput.count() > 0) {
  1889 | 
  1890 |             state =
  1891 |                 (
  1892 |                     await stateInput
  1893 |                         .inputValue()
  1894 |                         .catch(() => "")
  1895 |                 )
  1896 |                     .trim();
  1897 |         }
  1898 | 
  1899 |         if (!state) {
  1900 | 
  1901 |             const stateValue =
  1902 |                 stateField.locator(
  1903 |                     ".mat-select-value-text, " +
  1904 |                     ".mat-mdc-select-value-text, " +
  1905 |                     ".mat-mdc-select-min-line"
  1906 |                 ).first();
  1907 | 
  1908 |             if (await stateValue.count() > 0) {
  1909 | 
  1910 |                 state =
  1911 |                     (
  1912 |                         await stateValue
  1913 |                             .innerText()
  1914 |                             .catch(() => "")
  1915 |                     )
  1916 |                         .replace(/\s+/g, " ")
  1917 |                         .trim();
  1918 |             }
  1919 |         }
  1920 |     }
  1921 | 
  1922 |     if (!state) {
  1923 | 
  1924 |         const stateLabels =
  1925 |             page.locator(
  1926 |                 ModuleSelectors.S0066
  1927 |             );
  1928 | 
  1929 |         const stateCount =
  1930 |             await stateLabels.count();
  1931 | 
  1932 |         for (
  1933 |             let i = 0;
  1934 |             i < stateCount;
  1935 |             i++
  1936 |         ) {
  1937 | 
  1938 |             const element =
  1939 |                 stateLabels.nth(i);
  1940 | 
  1941 |             const text =
  1942 |                 (
  1943 |                     await element
  1944 |                         .innerText()
  1945 |                         .catch(() => "")
  1946 |                 )
  1947 |                     .replace(/\s+/g, " ")
  1948 |                     .trim();
  1949 | 
  1950 |             if (
  1951 |                 /^State$/i.test(text) ||
  1952 |                 /^State\s*:/i.test(text)
  1953 |             ) {
  1954 | 
  1955 |                 const parentText =
  1956 |                     await element
  1957 |                         .locator(ModuleSelectors.S0055)
```