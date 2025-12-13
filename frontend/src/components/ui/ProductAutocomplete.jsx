import React, { useState, useEffect, useRef } from 'react';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Package, Wrench, Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Helper functions for different product types
const getProductBadgeVariant = (product) => {
  if (product.group_name) return 'outline'; // Product group
  return product.type === 'product' ? 'default' : 'secondary';
};

const getProductIcon = (product) => {
  if (product.group_name) {
    return <Package className="h-3 w-3 mr-1" />;
  }
  return product.type === 'product' ? 
    <Package className="h-3 w-3 mr-1" /> : 
    <Wrench className="h-3 w-3 mr-1" />;
};

const getProductTypeLabel = (product) => {
  if (product.group_name) return 'group';
  return product.type || 'item';
};

const getProductDisplayName = (product) => {
  return product.group_name || product.name;
};

const getProductPrice = (product) => {
  return product.total_price || product.price || 0;
};

const ProductAutocomplete = ({ 
  value, 
  onChange, 
  onSelect, 
  placeholder = "Search products...", 
  className = "",
  disabled = false,
  showCreateOption = false,
  mode = "select", // "select" or "input"
  excludeGroups = false // Set to true to only show individual products, not groups
}) => {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchValue, setSearchValue] = useState(value || "");
  const inputRef = useRef(null);

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue.length > 0) {
        searchProducts(searchValue);
      } else {
        setProducts([]);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  const searchProducts = async (query) => {
    if (query.length < 2) {
      setProducts([]);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API}/products/search?q=${encodeURIComponent(query)}&sort_by=name`);
      if (response.ok) {
        let data = await response.json();
        
        // Filter out product groups if excludeGroups is true
        if (excludeGroups) {
          data = data.filter(item => !item.group_name || item.type !== 'group');
        }
        
        setProducts(data);
      }
    } catch (error) {
      console.error('Error searching products:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (product) => {
    if (mode === "select") {
      setSearchValue(product.name);
      onChange?.(product.name);
      onSelect?.(product);
      setOpen(false);
    } else {
      // For input mode, clear the search and close dropdown after selection
      setSearchValue("");
      onChange?.("");
      onSelect?.(product);
      setOpen(false);
    }
  };

  const handleInputChange = (newValue) => {
    setSearchValue(newValue);
    onChange?.(newValue);
    if (!open && newValue.length > 0) {
      setOpen(true);
    }
  };

  const selectedProduct = products.find(p => p.name === searchValue);

  if (mode === "input") {
    return (
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={searchValue}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className={cn(
            "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            className
          )}
          onFocus={() => {
            if (searchValue.length > 1) setOpen(true);
          }}
          onBlur={(e) => {
            // Delay closing to allow for clicks on dropdown items
            setTimeout(() => {
              setOpen(false);
            }, 200);
          }}
        />
        
        {/* Dropdown positioned absolutely below the input */}
        {open && searchValue.length > 1 && (
          <div 
            className="absolute top-full left-0 right-0 z-50 mt-1 rounded-md border bg-popover shadow-md"
            onMouseDown={(e) => e.preventDefault()} // Prevent input blur when clicking dropdown
          >
            <Command>
              <CommandList>
                {loading ? (
                  <div className="p-4 text-sm text-muted-foreground">Searching...</div>
                ) : products.length === 0 && searchValue.length > 1 ? (
                  <CommandEmpty>
                    <div className="p-4 text-center">
                      <p className="text-sm text-muted-foreground mb-2">No products found</p>
                      {showCreateOption && (
                        <p className="text-xs text-muted-foreground">
                          Continue typing to create "{searchValue}"
                        </p>
                      )}
                    </div>
                  </CommandEmpty>
                ) : (
                  <CommandGroup>
                    {products.slice(0, 8).map((product) => (
                      <CommandItem
                        key={product.id}
                        value={product.name}
                        onSelect={() => handleSelect(product)}
                        className="flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex items-center space-x-2 flex-1">
                          <Badge variant={getProductBadgeVariant(product)} className="text-xs">
                            {getProductIcon(product)}
                            {getProductTypeLabel(product)}
                          </Badge>
                          <span className="flex-1 truncate">{getProductDisplayName(product)}</span>
                        </div>
                        <div className="text-right text-xs text-muted-foreground">
                          ${getProductPrice(product).toFixed(2)}
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </div>
        )}
      </div>
    );
  }

  // Select mode (combobox style)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("justify-between", className)}
        >
          <div className="flex items-center space-x-2 flex-1 text-left">
            {selectedProduct ? (
              <>
                <Badge variant={getProductBadgeVariant(selectedProduct)} className="text-xs">
                  {getProductIcon(selectedProduct)}
                  {getProductTypeLabel(selectedProduct)}
                </Badge>
                <span className="truncate">{getProductDisplayName(selectedProduct)}</span>
                <span className="text-xs text-muted-foreground ml-auto">
                  ${getProductPrice(selectedProduct).toFixed(2)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0">
        <Command>
          <CommandInput 
            placeholder={placeholder}
            value={searchValue}
            onValueChange={handleInputChange}
          />
          <CommandList>
            {loading ? (
              <div className="p-4 text-sm text-muted-foreground">Searching...</div>
            ) : products.length === 0 && searchValue.length > 1 ? (
              <CommandEmpty>
                <div className="p-4 text-center">
                  <p className="text-sm text-muted-foreground">No products found</p>
                </div>
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {products.slice(0, 10).map((product) => (
                  <CommandItem
                    key={product.id}
                    value={product.name}
                    onSelect={() => handleSelect(product)}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center space-x-2 flex-1">
                        <Badge variant={getProductBadgeVariant(product)} className="text-xs">
                          {getProductIcon(product)}
                          {getProductTypeLabel(product)}
                        </Badge>
                        <span className="flex-1">{getProductDisplayName(product)}</span>
                        {(product.description || (product.group_name && product.items)) && (
                          <span className="text-xs text-muted-foreground truncate max-w-32">
                            {product.description || (product.group_name ? `${product.items?.length || 0} items` : '')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-medium">${getProductPrice(product).toFixed(2)}</span>
                        <Check
                          className={cn(
                            "ml-auto h-4 w-4",
                            selectedProduct?.id === product.id ? "opacity-100" : "opacity-0"
                          )}
                        />
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default ProductAutocomplete;